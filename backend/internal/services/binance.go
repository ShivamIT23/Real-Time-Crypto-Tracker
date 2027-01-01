package services

import (
	"encoding/json"
	"fmt"
	"log"
	"math"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/ShivamIT23/Real-Time-Crypto-Tracker/backend/internal/ws"
	"github.com/gorilla/websocket"
)

const historyRetention = 20 * time.Minute

type PricePoint struct {
	Price float64 `json:"price"`
	Time  int64   `json:"time"`
}

type HistorySnapshot struct {
	Prices  map[string]float64      `json:"prices"`
	Open    map[string]float64      `json:"open"`
	High    map[string]float64      `json:"high"`
	Low     map[string]float64      `json:"low"`
	History map[string][]PricePoint `json:"history"`
}

type BinanceTradeResponse struct {
	Stream string `json:"stream"`
	Data   struct {
		Symbol string `json:"s"`
		Price  string `json:"p"`
	} `json:"data"`
}

type BinanceStream struct {
	Hub         *ws.Hub
	SymbolMap   map[string]string // e.g., "btcusdt": "btc"
	prices      map[string]float64
	history     map[string][]PricePoint
	historyFile string
	pricesMu    sync.RWMutex
	StreamNames []string
}

func NewBinanceStream(hub *ws.Hub, symbolMap map[string]string, historyFile string) *BinanceStream {
	var streams []string
	for bSymbol := range symbolMap {
		streams = append(streams, fmt.Sprintf("%s@trade", strings.ToLower(bSymbol)))
	}

	bs := &BinanceStream{
		Hub:         hub,
		SymbolMap:   symbolMap,
		prices:      make(map[string]float64),
		history:     make(map[string][]PricePoint),
		historyFile: historyFile,
		StreamNames: streams,
	}
	bs.loadHistory()
	return bs
}

func (bs *BinanceStream) loadHistory() {
	if bs.historyFile == "" {
		return
	}
	data, err := os.ReadFile(bs.historyFile)
	if err != nil {
		return
	}
	var loaded map[string][]PricePoint
	if err := json.Unmarshal(data, &loaded); err != nil {
		log.Printf("history load error (%s): %v", bs.historyFile, err)
		return
	}

	cutoff := time.Now().Add(-historyRetention).UnixMilli()
	bs.pricesMu.Lock()
	defer bs.pricesMu.Unlock()
	for coin, pts := range loaded {
		var kept []PricePoint
		for _, pt := range pts {
			if pt.Time >= cutoff && !math.IsNaN(pt.Price) && !math.IsInf(pt.Price, 0) {
				kept = append(kept, pt)
			}
		}
		if len(kept) > 0 {
			bs.history[coin] = kept
			bs.prices[coin] = kept[len(kept)-1].Price
		}
	}
}

func (bs *BinanceStream) pruneAndSave(saveToDisk bool) {
	cutoff := time.Now().Add(-historyRetention).UnixMilli()

	bs.pricesMu.Lock()
	snapshot := make(map[string][]PricePoint, len(bs.history))
	for coin, pts := range bs.history {
		idx := 0
		for idx < len(pts) && pts[idx].Time < cutoff {
			idx++
		}
		if idx > 0 {
			pts = append([]PricePoint(nil), pts[idx:]...)
		}
		if len(pts) == 0 {
			delete(bs.history, coin)
			continue
		}
		bs.history[coin] = pts
		copied := make([]PricePoint, len(pts))
		copy(copied, pts)
		snapshot[coin] = copied
	}
	bs.pricesMu.Unlock()

	if !saveToDisk || bs.historyFile == "" {
		return
	}

	if err := os.MkdirAll(filepath.Dir(bs.historyFile), 0o755); err != nil {
		log.Printf("history mkdir error: %v", err)
		return
	}
	encoded, err := json.Marshal(snapshot)
	if err != nil {
		log.Printf("history marshal error: %v", err)
		return
	}
	tmp := bs.historyFile + ".tmp"
	if err := os.WriteFile(tmp, encoded, 0o644); err != nil {
		log.Printf("history write error: %v", err)
		return
	}
	if err := os.Rename(tmp, bs.historyFile); err != nil {
		log.Printf("history rename error: %v", err)
	}
}

func (bs *BinanceStream) GetLatestPrices() map[string]float64 {
	bs.pricesMu.RLock()
	defer bs.pricesMu.RUnlock()
	out := make(map[string]float64, len(bs.prices))
	for k, v := range bs.prices {
		out[k] = v
	}
	return out
}

func (bs *BinanceStream) GetHistorySnapshot() HistorySnapshot {
	cutoff := time.Now().Add(-historyRetention).UnixMilli()

	bs.pricesMu.RLock()
	defer bs.pricesMu.RUnlock()

	res := HistorySnapshot{
		Prices:  make(map[string]float64, len(bs.prices)),
		Open:    make(map[string]float64, len(bs.prices)),
		High:    make(map[string]float64, len(bs.prices)),
		Low:     make(map[string]float64, len(bs.prices)),
		History: make(map[string][]PricePoint, len(bs.history)),
	}

	for coin, pts := range bs.history {
		var valid []PricePoint
		for _, pt := range pts {
			if pt.Time >= cutoff {
				valid = append(valid, pt)
			}
		}
		if len(valid) == 0 {
			continue
		}
		res.History[coin] = valid
		res.Open[coin] = valid[0].Price
		res.Prices[coin] = valid[len(valid)-1].Price
		hi, lo := valid[0].Price, valid[0].Price
		for _, pt := range valid[1:] {
			if pt.Price > hi {
				hi = pt.Price
			}
			if pt.Price < lo {
				lo = pt.Price
			}
		}
		res.High[coin] = hi
		res.Low[coin] = lo
	}

	for coin, price := range bs.prices {
		if _, ok := res.Prices[coin]; !ok {
			res.Prices[coin] = price
		}
	}

	return res
}

func (bs *BinanceStream) Start() {
	url := fmt.Sprintf("wss://stream.binance.com:9443/stream?streams=%s", strings.Join(bs.StreamNames, "/"))

	broadcastTicker := time.NewTicker(2 * time.Second)
	defer broadcastTicker.Stop()

	saveTicker := time.NewTicker(30 * time.Second)
	defer saveTicker.Stop()

	// 20-minute retention cleanup cron
	pruneCron := time.NewTicker(20 * time.Minute)
	defer pruneCron.Stop()

	// Broadcast + persistence + 20-minute cleanup loop
	go func() {
		for {
			select {
			case <-broadcastTicker.C:
				now := time.Now().UnixMilli()
				cutoff := now - historyRetention.Milliseconds()

				bs.pricesMu.Lock()
				msg := make(map[string]float64, len(bs.prices))
				for k, v := range bs.prices {
					msg[k] = v
					pts := append(bs.history[k], PricePoint{Price: v, Time: now})
					idx := 0
					for idx < len(pts) && pts[idx].Time < cutoff {
						idx++
					}
					if idx > 0 {
						pts = append([]PricePoint(nil), pts[idx:]...)
					}
					bs.history[k] = pts
				}
				bs.pricesMu.Unlock()

				if len(msg) > 0 {
					bs.Hub.Broadcast <- msg
				}

			case <-saveTicker.C:
				bs.pruneAndSave(true)

			case <-pruneCron.C:
				bs.pruneAndSave(true)
			}
		}
	}()

	for {
		c, _, err := websocket.DefaultDialer.Dial(url, nil)
		if err != nil {
			log.Printf("dial error for %v: %v", bs.StreamNames, err)
			time.Sleep(5 * time.Second)
			continue
		}

		log.Printf("Connected to Binance WebSocket for %v", bs.StreamNames)

		for {
			_, message, err := c.ReadMessage()
			if err != nil {
				log.Println("read:", err)
				c.Close()
				break
			}

			var resp BinanceTradeResponse
			if err := json.Unmarshal(message, &resp); err != nil {
				log.Println("unmarshal:", err)
				continue
			}

			price, err := strconv.ParseFloat(resp.Data.Price, 64)
			if err != nil || math.IsNaN(price) || math.IsInf(price, 0) {
				continue
			}

			bSymbol := strings.ToLower(resp.Data.Symbol)
			if key, ok := bs.SymbolMap[bSymbol]; ok {
				bs.pricesMu.Lock()
				bs.prices[key] = price
				bs.pricesMu.Unlock()
			}
		}

		time.Sleep(2 * time.Second)
	}
}
