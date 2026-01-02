package main

import (
	"encoding/json"
	"log"
	"net/http"
	"sync"

	"github.com/gorilla/websocket"
	"github.com/pion/webrtc/v3"
)

var upgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool {
		return true
	},
}

type Room struct {
	clients map[*websocket.Conn]bool
	mu      sync.Mutex
}

var rooms = make(map[string]*Room)
var roomsMu sync.RWMutex

type Message struct {
	Type    string          `json:"type"`
	Payload json.RawMessage `json:"payload,omitempty"`
}

type JoinPayload struct {
	RoomID string `json:"roomId"`
}

type JoinedPayload struct {
	ClientCount int `json:"clientCount"`
}

type ErrorPayload struct {
	Message string `json:"message"`
}

type SignalPayload struct {
	Type      string                    `json:"type"`
	Offer     *webrtc.SessionDescription `json:"offer,omitempty"`
	Answer    *webrtc.SessionDescription `json:"answer,omitempty"`
	Candidate *webrtc.ICECandidateInit   `json:"candidate,omitempty"`
}

func handleWebSocket(w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Println("Upgrade error:", err)
		return
	}
	defer conn.Close()

	var currentRoom *Room
	var roomID string

	log.Println("✅ New WebSocket connection established")

	for {
		var msg Message
		err := conn.ReadJSON(&msg)
		if err != nil {
			log.Println("❌ Read error:", err)
			break
		}

		log.Printf("📨 Received message type: %s", msg.Type)

		switch msg.Type {
		case "join":
			var joinData JoinPayload
			if err := json.Unmarshal(msg.Payload, &joinData); err != nil {
				log.Println("❌ Join unmarshal error:", err)
				continue
			}
			roomID = joinData.RoomID

			log.Printf("👤 Client attempting to join room: %s", roomID)

			roomsMu.Lock()
			room, exists := rooms[roomID]
			if !exists {
				room = &Room{
					clients: make(map[*websocket.Conn]bool),
				}
				rooms[roomID] = room
				log.Printf("🆕 Created new room: %s", roomID)
			}
			roomsMu.Unlock()

			room.mu.Lock()
			if len(room.clients) >= 2 {
				room.mu.Unlock()
				errorPayload, _ := json.Marshal(ErrorPayload{Message: "Room penuh"})
				conn.WriteJSON(Message{Type: "error", Payload: errorPayload})
				log.Printf("⚠️ Room %s is full", roomID)
				continue
			}
			room.clients[conn] = true
			clientCount := len(room.clients)
			room.mu.Unlock()

			currentRoom = room

			log.Printf("✅ Client joined room %s, total clients: %d", roomID, clientCount)

			// Notify client of successful join
			joinedPayload, _ := json.Marshal(JoinedPayload{ClientCount: clientCount})
			conn.WriteJSON(Message{
				Type:    "joined",
				Payload: joinedPayload,
			})

			// Notify other clients
			if clientCount > 1 {
				broadcastToRoom(room, conn, Message{Type: "peer-joined"})
				log.Printf("👥 Notified peers in room %s", roomID)
			}

		case "signal":
			if currentRoom != nil {
				// Validate signal payload structure
				var signalData SignalPayload
				if err := json.Unmarshal(msg.Payload, &signalData); err != nil {
					log.Printf("⚠️ Invalid signal format: %v", err)
					continue
				}

				log.Printf("🔄 Broadcasting %s signal in room %s", signalData.Type, roomID)
				
				// Validate WebRTC signal types
				switch signalData.Type {
				case "offer":
					if signalData.Offer == nil {
						log.Println("⚠️ Offer signal missing offer data")
						continue
					}
					log.Printf("📞 Valid offer signal: SDP type=%s", signalData.Offer.Type)
				case "answer":
					if signalData.Answer == nil {
						log.Println("⚠️ Answer signal missing answer data")
						continue
					}
					log.Printf("📞 Valid answer signal: SDP type=%s", signalData.Answer.Type)
				case "ice":
					if signalData.Candidate == nil {
						log.Println("⚠️ ICE signal missing candidate data")
						continue
					}
				default:
					log.Printf("⚠️ Unknown signal type: %s", signalData.Type)
					continue
				}

				broadcastToRoom(currentRoom, conn, msg)
			} else {
				log.Println("⚠️ Signal received but no current room")
			}
		}
	}

	// Cleanup on disconnect
	if currentRoom != nil {
		currentRoom.mu.Lock()
		delete(currentRoom.clients, conn)
		clientCount := len(currentRoom.clients)
		currentRoom.mu.Unlock()

		log.Printf("🔌 Client disconnected from room %s, remaining: %d", roomID, clientCount)

		if clientCount == 0 {
			roomsMu.Lock()
			delete(rooms, roomID)
			roomsMu.Unlock()
			log.Printf("🗑️ Room %s deleted (empty)", roomID)
		} else {
			broadcastToRoom(currentRoom, conn, Message{Type: "peer-left"})
			log.Printf("👋 Notified remaining client about peer leaving room %s", roomID)
		}
	}
}

func broadcastToRoom(room *Room, sender *websocket.Conn, msg Message) {
	room.mu.Lock()
	defer room.mu.Unlock()

	broadcastCount := 0
	for client := range room.clients {
		if client != sender {
			err := client.WriteJSON(msg)
			if err != nil {
				log.Printf("❌ Broadcast error to client: %v", err)
				client.Close()
				delete(room.clients, client)
			} else {
				broadcastCount++
			}
		}
	}
	log.Printf("📤 Broadcast message type '%s' to %d client(s)", msg.Type, broadcastCount)
}

func main() {
	// Serve static files
	http.Handle("/", http.FileServer(http.Dir("./static")))
	
	// WebSocket endpoint
	http.HandleFunc("/ws", handleWebSocket)

	log.Println("🚀 Server starting on :8080")
	log.Println("📁 Serving static files from ./static")
	log.Println("🔌 WebSocket endpoint: ws://localhost:8080/ws")
	log.Fatal(http.ListenAndServe(":8080", nil))
}