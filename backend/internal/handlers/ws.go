package handlers

import (
	"net/http"
	"strings"

	"github.com/ShivamIT23/Real-Time-Crypto-Tracker/backend/internal/ws"
	"github.com/gorilla/websocket"
)

var allowedOrigins = map[string]bool{
	"https://real-time-crypto.shivam-gupta.in":     true,
	"https://real-time-crypto-tracker-six.vercel.app": true,
	"http://localhost:3000":                        true,
}

// IsAllowedOrigin reports whether the request Origin is in the CORS/WebSocket allowlist.
func IsAllowedOrigin(origin string) bool {
	return allowedOrigins[strings.TrimRight(origin, "/")]
}

var upgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool {
		return IsAllowedOrigin(r.Header.Get("Origin"))
	},
}

func ServeWS(hub *ws.Hub, initialPrices map[string]float64, w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}

	client := &ws.Client{
		Conn: conn,
		Send: make(chan map[string]float64, 8),
	}

	hub.Register <- client

	if len(initialPrices) > 0 {
		select {
		case client.Send <- initialPrices:
		default:
		}
	}

	go writePump(client)
	go readPump(hub, client)
}

func readPump(hub *ws.Hub, client *ws.Client) {
	defer func() {
		hub.Unregister <- client
		client.Conn.Close()
	}()

	for {
		_, _, err := client.Conn.ReadMessage()
		if err != nil {
			break
		}
	}
}

func writePump(client *ws.Client) {
	for msg := range client.Send {
		client.Conn.WriteJSON(msg)
	}
}

