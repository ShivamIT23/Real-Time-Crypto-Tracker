package main

import (
	"encoding/json"
	"log"
	"net/http"

	"github.com/ShivamIT23/Real-Time-Crypto-Tracker/backend/internal/handlers"
	"github.com/ShivamIT23/Real-Time-Crypto-Tracker/backend/internal/services"
	"github.com/ShivamIT23/Real-Time-Crypto-Tracker/backend/internal/ws"

	"github.com/go-chi/chi/v5"
)

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" && handlers.IsAllowedOrigin(origin) {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

type marketGroup struct {
	name    string
	symbols map[string]string
}

func main() {
	r := chi.NewRouter()
	r.Use(corsMiddleware)

	groups := []marketGroup{
		{
			name: "main",
			symbols: map[string]string{
				"btcusdt": "btc", "ethusdt": "eth", "solusdt": "sol",
				"bnbusdt": "bnb", "xrpusdt": "xrp", "adausdt": "ada",
				"dogeusdt": "doge", "trxusdt": "trx", "dotusdt": "dot",
				"ltcusdt": "ltc",
			},
		},
		{
			name: "eth",
			symbols: map[string]string{
				"linkusdt": "link", "uniusdt": "uni", "polusdt": "pol",
				"pepeusdt": "pepe", "shibusdt": "shib", "arbusdt": "arb",
				"opusdt": "op", "ldousdt": "ldo", "aaveusdt": "aave",
				"mkrusdt": "mkr",
			},
		},
		{
			name: "sol",
			symbols: map[string]string{
				"jupusdt": "jup", "pythusdt": "pyth", "renderusdt": "render",
				"bonkusdt": "bonk", "wifusdt": "wif", "rayusdt": "ray",
				"jtousdt": "jto", "popcatusdt": "popcat", "tnsrusdt": "tnsr",
			},
		},
		{
			name: "market",
			symbols: map[string]string{
				"avaxusdt": "avax", "nearusdt": "near", "atomusdt": "atom",
				"suiusdt": "sui", "aptusdt": "apt", "ftmusdt": "ftm",
				"algousdt": "algo", "hbarusdt": "hbar", "icpusdt": "icp",
				"vetusdt": "vet",
			},
		},
		{
			name: "trending",
			symbols: map[string]string{
				"fetusdt": "fet", "taousdt": "tao", "flokiusdt": "floki",
				"turbousdt": "turbo", "bomeusdt": "bome", "mewusdt": "mew",
				"brettusdt": "brett", "mogusdt": "mog", "neirousdt": "neiro",
			},
		},
	}

	var mainHub *ws.Hub
	var mainStream *services.BinanceStream

	for _, g := range groups {
		hub := ws.NewHub()
		go hub.Run()

		stream := services.NewBinanceStream(hub, g.symbols, "data/history_"+g.name+".json")
		go stream.Start()

		if g.name == "main" {
			mainHub = hub
			mainStream = stream
		}

		r.Get("/ws/"+g.name, func(w http.ResponseWriter, req *http.Request) {
			handlers.ServeWS(hub, stream.GetLatestPrices(), w, req)
		})

		r.Get("/api/history/"+g.name, func(w http.ResponseWriter, req *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(stream.GetHistorySnapshot())
		})
	}

	// Backward-compatible /ws route pointing to main
	r.Get("/ws", func(w http.ResponseWriter, req *http.Request) {
		handlers.ServeWS(mainHub, mainStream.GetLatestPrices(), w, req)
	})

	log.Println("Server running on :8080")
	log.Println("Endpoints: /ws/main, /ws/eth, /ws/sol, /ws/market, /ws/trending, /api/history/{group}")
	log.Fatal(http.ListenAndServe(":8080", r))
}
