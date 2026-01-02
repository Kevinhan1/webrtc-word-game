// Game State
const gameState = {
    playerName: '',
    roomCode: '',
    myWords: [],
    opponentWords: [],
    opponentName: '',
    isMyTurn: false,
    currentWordIndex: 0,
    opponentCurrentWordIndex: 0,
    isHost: false,
    wordsSubmitted: false,
    opponentWordsSubmitted: false,
    wordTimer: null,
    connected: false
};

// WebRTC and WebSocket
let ws;
let peerConnection;
let dataChannel;

const configuration = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
    ]
};

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    console.log('App initialized');
});

function setupEventListeners() {
    document.getElementById('joinBtn').addEventListener('click', joinRoom);
    document.getElementById('submitWordsBtn').addEventListener('click', submitWords);
    document.getElementById('guessInput').addEventListener('input', handleTyping);
    document.getElementById('submitGuessBtn').addEventListener('click', submitGuess);
    document.getElementById('playAgainBtn').addEventListener('click', () => location.reload());
}

// WebSocket Connection
function connectWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    
    console.log('Connecting to:', wsUrl);
    
    document.getElementById('setupStatus').textContent = 'Menghubungkan ke server...';
    document.getElementById('setupStatus').style.color = '#ffc107';
    
    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
        console.log('✅ WebSocket connected');
        document.getElementById('setupStatus').textContent = 'Bergabung ke room...';
        document.getElementById('setupStatus').style.color = '#28a745';
        
        const joinPayload = JSON.stringify({ roomId: gameState.roomCode });
        const joinMsg = {
            type: 'join',
            payload: JSON.parse(joinPayload)
        };
        console.log('Sending join request:', joinMsg);
        ws.send(JSON.stringify(joinMsg));
    };

    ws.onmessage = async (event) => {
        const msg = JSON.parse(event.data);
        console.log('📨 Received:', msg);

        switch (msg.type) {
            case 'joined':
                let data;
                try {
                    data = typeof msg.payload === 'string' ? JSON.parse(msg.payload) : msg.payload;
                } catch (e) {
                    console.error('Parse error:', e);
                    return;
                }
                
                console.log('✅ Joined room! Client count:', data.clientCount);
                
                if (data.clientCount === 1) {
                    gameState.isHost = true;
                    document.getElementById('setupStatus').textContent = 
                        `Menunggu pemain lain... Kode Room: ${gameState.roomCode}`;
                    document.getElementById('setupStatus').style.color = '#28a745';
                    document.getElementById('setupStatus').style.fontSize = '1.2em';
                    document.getElementById('setupStatus').style.fontWeight = 'bold';
                } else if (data.clientCount === 2) {
                    document.getElementById('setupStatus').textContent = 
                        'Menghubungkan dengan pemain lain...';
                    document.getElementById('setupStatus').style.color = '#28a745';
                }
                break;

            case 'peer-joined':
                console.log('👥 Peer joined, initiating connection');
                document.getElementById('setupStatus').textContent = 
                    'Pemain kedua bergabung! Menghubungkan...';
                if (gameState.isHost) {
                    setTimeout(() => createOffer(), 1000);
                }
                break;

            case 'signal':
                await handleSignal(msg.payload);
                break;

            case 'error':
                let errorData;
                try {
                    errorData = typeof msg.payload === 'string' ? JSON.parse(msg.payload) : msg.payload;
                } catch (e) {
                    errorData = { message: 'Unknown error' };
                }
                alert(errorData.message);
                location.reload();
                break;

            case 'peer-left':
                alert('Pemain lain keluar dari room');
                location.reload();
                break;
        }
    };

    ws.onerror = (error) => {
        console.error('❌ WebSocket error:', error);
        document.getElementById('setupStatus').textContent = 
            'Koneksi error. Silakan coba lagi.';
        document.getElementById('setupStatus').style.color = '#dc3545';
        document.getElementById('joinBtn').disabled = false;
    };

    ws.onclose = () => {
        console.log('🔌 WebSocket disconnected');
        if (!gameState.connected) {
            document.getElementById('setupStatus').textContent = 
                'Koneksi terputus. Silakan refresh halaman.';
            document.getElementById('setupStatus').style.color = '#dc3545';
        }
    };
}

// WebRTC Setup
async function createOffer() {
    try {
        console.log('📞 Creating offer...');
        peerConnection = new RTCPeerConnection(configuration);
        setupPeerConnection();

        dataChannel = peerConnection.createDataChannel('game');
        setupDataChannel(dataChannel);

        const offer = await peerConnection.createOffer();
        await peerConnection.setLocalDescription(offer);

        const signalPayload = JSON.stringify({ type: 'offer', offer: offer });
        ws.send(JSON.stringify({
            type: 'signal',
            payload: JSON.parse(signalPayload)
        }));
        console.log('✅ Offer sent');
    } catch (error) {
        console.error('❌ Error creating offer:', error);
    }
}

async function handleSignal(payload) {
    try {
        const signal = typeof payload === 'string' ? JSON.parse(payload) : payload;
        console.log('🔄 Handling signal:', signal.type);

        if (signal.type === 'offer') {
            peerConnection = new RTCPeerConnection(configuration);
            setupPeerConnection();

            peerConnection.ondatachannel = (event) => {
                dataChannel = event.channel;
                setupDataChannel(dataChannel);
            };

            await peerConnection.setRemoteDescription(new RTCSessionDescription(signal.offer));
            const answer = await peerConnection.createAnswer();
            await peerConnection.setLocalDescription(answer);

            const signalPayload = JSON.stringify({ type: 'answer', answer: answer });
            ws.send(JSON.stringify({
                type: 'signal',
                payload: JSON.parse(signalPayload)
            }));
            console.log('✅ Answer sent');
        } else if (signal.type === 'answer') {
            await peerConnection.setRemoteDescription(new RTCSessionDescription(signal.answer));
            console.log('✅ Answer received');
        } else if (signal.type === 'ice') {
            await peerConnection.addIceCandidate(new RTCIceCandidate(signal.candidate));
            console.log('✅ ICE candidate added');
        }
    } catch (error) {
        console.error('❌ Error handling signal:', error);
    }
}

function setupPeerConnection() {
    peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
            const signalPayload = JSON.stringify({ type: 'ice', candidate: event.candidate });
            ws.send(JSON.stringify({
                type: 'signal',
                payload: JSON.parse(signalPayload)
            }));
        }
    };

    peerConnection.onconnectionstatechange = () => {
        console.log('🔗 Connection state:', peerConnection.connectionState);
        if (peerConnection.connectionState === 'connected') {
            gameState.connected = true;
            console.log('✅ Peer connection established');
        } else if (peerConnection.connectionState === 'failed') {
            console.error('❌ Peer connection failed');
            alert('Koneksi gagal. Silakan coba lagi.');
            location.reload();
        }
    };
}

function setupDataChannel(channel) {
    channel.onopen = () => {
        console.log('✅ Data channel opened');
        gameState.connected = true;
        sendPlayerInfo();
    };

    channel.onmessage = (event) => {
        const data = JSON.parse(event.data);
        handleGameMessage(data);
    };

    channel.onerror = (error) => {
        console.error('❌ Data channel error:', error);
    };

    channel.onclose = () => {
        console.log('🔌 Data channel closed');
    };
}

// Room Management
function joinRoom() {
    const name = document.getElementById('playerName').value.trim();
    let room = document.getElementById('roomCode').value.trim();

    if (!name) {
        alert('Masukkan nama Anda');
        return;
    }

    if (name.length < 2) {
        alert('Nama minimal 2 karakter');
        return;
    }

    gameState.playerName = name;

    if (!room) {
        room = generateRoomCode();
        console.log('Generated room code:', room);
    }

    gameState.roomCode = room.toUpperCase();
    
    document.getElementById('joinBtn').disabled = true;
    document.getElementById('playerName').disabled = true;
    document.getElementById('roomCode').disabled = true;
    
    console.log(`Player "${name}" joining room "${gameState.roomCode}"`);
    
    connectWebSocket();
}

function generateRoomCode() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
}

// Words Setup with Timer
function submitWords() {
    const words = [];
    for (let i = 1; i <= 5; i++) {
        const word = document.getElementById(`word${i}`).value.trim().toLowerCase();
        if (!word || word.length < 2) {
            alert(`Kata ${i} minimal 2 huruf`);
            return;
        }
        words.push(word);
    }

    gameState.myWords = words;
    gameState.wordsSubmitted = true;

    console.log('My words:', words);

    sendGameData({
        type: 'words',
        words: words
    });

    document.getElementById('wordsStatus').textContent = 'Menunggu lawan...';
    document.getElementById('wordsStatus').style.color = '#28a745';
    document.getElementById('submitWordsBtn').disabled = true;
    
    for (let i = 1; i <= 5; i++) {
        document.getElementById(`word${i}`).disabled = true;
    }

    checkStartGame();
}

function startWordTimer() {
    let timeLeft = 100;
    const timerEl = document.getElementById('wordTimer');
    timerEl.textContent = `Waktu tersisa: ${timeLeft} detik`;
    
    gameState.wordTimer = setInterval(() => {
        timeLeft--;
        timerEl.textContent = `Waktu tersisa: ${timeLeft} detik`;
        
        if (timeLeft <= 5) {
            timerEl.style.color = '#dc3545';
            timerEl.style.background = '#f8d7da';
        }
        
        if (timeLeft <= 0) {
            clearInterval(gameState.wordTimer);
            if (!gameState.wordsSubmitted) {
                alert('Waktu habis! Anda akan didiskualifikasi.');
                location.reload();
            }
        }
    }, 1000);
}

// Game Logic
function handleGameMessage(data) {
    console.log('🎮 Game message:', data.type);
    
    switch (data.type) {
        case 'player-info':
            gameState.opponentName = data.name;
            console.log('Opponent name:', data.name);
            document.getElementById('setupStatus').textContent = 
                `Terhubung dengan ${data.name}!`;
            document.getElementById('setupStatus').style.color = '#28a745';
            
            setTimeout(() => {
                showScreen('wordsScreen');
                startWordTimer();
            }, 1000);
            break;

        case 'words':
            console.log('Received opponent words');
            gameState.opponentWords = data.words;
            gameState.opponentWordsSubmitted = true;
            checkStartGame();
            break;

        case 'typing':
            handleOpponentTyping(data.text);
            break;

        case 'correct':
            handleOpponentCorrect(data.wordIndex);
            break;

        case 'wrong':
            // Lawan salah, sekarang giliran saya
            console.log('❌ Opponent guessed wrong! Now my turn');
            gameState.isMyTurn = true;
            updateTurnDisplay();
            break;

        case 'first-turn':
            gameState.isMyTurn = data.isMyTurn;
            console.log('My turn:', gameState.isMyTurn);
            break;
    }
}

function checkStartGame() {
    if (gameState.wordsSubmitted && gameState.opponentWordsSubmitted) {
        console.log('Both players ready! Starting countdown...');
        if (gameState.wordTimer) {
            clearInterval(gameState.wordTimer);
        }
        startCountdown();
    }
}

function startCountdown() {
    showScreen('countdownScreen');
    let count = 3;
    const countdownEl = document.getElementById('countdownNum');

    const interval = setInterval(() => {
        count--;
        if (count > 0) {
            countdownEl.textContent = count;
        } else {
            clearInterval(interval);
            startGame();
        }
    }, 1000);
}

function startGame() {
    console.log('🎮 Game started!');
    showScreen('gameScreen');

    if (gameState.isHost) {
        // Host menentukan siapa yang jalan pertama
        gameState.isMyTurn = Math.random() < 0.5;
        
        // Kirim info giliran ke opponent
        sendGameData({
            type: 'first-turn',
            isMyTurn: !gameState.isMyTurn
        });
        console.log('Host turn:', gameState.isMyTurn);
    }

    setupGameBoard();
    updateTurnDisplay();
}

function setupGameBoard() {
    document.getElementById('currentPlayer').textContent = gameState.playerName;

    // My words display
    const myWordsDiv = document.getElementById('myWords');
    myWordsDiv.innerHTML = '';
    gameState.myWords.forEach((word, idx) => {
        const div = document.createElement('div');
        div.className = 'word-item';
        div.id = `my-word-${idx}`;
        div.innerHTML = `
            <span>${word}</span>
            <span class="checkmark" style="display:none">✓</span>
        `;
        myWordsDiv.appendChild(div);
    });

    // Opponent words display
    const opponentWordsDiv = document.getElementById('opponentWords');
    opponentWordsDiv.innerHTML = '';
    gameState.opponentWords.forEach((word, idx) => {
        const div = document.createElement('div');
        div.className = 'word-item';
        div.id = `opp-word-${idx}`;
        const displayText = idx === 0 ? word : `${word[0].toUpperCase()}${'_'.repeat(word.length - 1)}`;
        div.innerHTML = `
            <span>${displayText}</span>
            <span class="checkmark" style="display:none">✓</span>
        `;
        opponentWordsDiv.appendChild(div);
    });

    // Guess area
    document.getElementById('hintWord').textContent = gameState.opponentWords[0];
    
    const targetWordsDiv = document.getElementById('targetWords');
    targetWordsDiv.innerHTML = '';
    for (let i = 1; i < 5; i++) {
        const div = document.createElement('div');
        div.className = 'target-word';
        div.id = `target-word-${i}`;
        const firstLetter = gameState.opponentWords[i][0].toUpperCase();
        const wordLength = gameState.opponentWords[i].length;
        div.textContent = `${firstLetter}${'_'.repeat(wordLength - 1)}`;
        targetWordsDiv.appendChild(div);
    }
}

function updateTurnDisplay() {
    const indicator = document.getElementById('turnIndicator');
    const guessInput = document.getElementById('guessInput');
    const submitBtn = document.getElementById('submitGuessBtn');
    const guessTitle = document.getElementById('guessTitle');

    if (gameState.isMyTurn) {
        indicator.textContent = '🎯 Giliran Anda';
        indicator.style.background = '#d4edda';
        guessInput.disabled = false;
        submitBtn.disabled = false;
        guessInput.value = '';
        guessInput.focus();
        guessTitle.textContent = 'Tebak Kata Lawan';
        updateActiveTargetWord();
    } else {
        indicator.textContent = '⏳ Giliran Lawan';
        indicator.style.background = '#fff3cd';
        guessInput.disabled = true;
        submitBtn.disabled = true;
        guessInput.value = '';
        guessTitle.textContent = `${gameState.opponentName} Sedang Menebak...`;
        clearActiveTargetWord();
    }
}

function updateActiveTargetWord() {
    document.querySelectorAll('.target-word').forEach(el => el.classList.remove('active'));
    const currentTarget = document.getElementById(`target-word-${gameState.currentWordIndex + 1}`);
    if (currentTarget && !currentTarget.classList.contains('guessed')) {
        currentTarget.classList.add('active');
    }
}

function clearActiveTargetWord() {
    document.querySelectorAll('.target-word').forEach(el => el.classList.remove('active'));
}

function handleTyping(e) {
    if (!gameState.isMyTurn) return;

    const text = e.target.value.toLowerCase().trim();
    
    // Kirim info bahwa player sedang mengetik
    sendGameData({
        type: 'typing',
        text: text
    });
}

function submitGuess() {
    if (!gameState.isMyTurn) return;
    if (gameState.currentWordIndex >= 4) return;

    const guess = document.getElementById('guessInput').value.toLowerCase().trim();
    
    if (!guess) {
        alert('Masukkan tebakan Anda!');
        return;
    }

    const targetWord = gameState.opponentWords[gameState.currentWordIndex + 1];
    
    if (guess === targetWord) {
        // BENAR!
        console.log('✅ Correct guess!');
        markWordGuessed(gameState.currentWordIndex + 1, true);
        
        sendGameData({
            type: 'correct',
            wordIndex: gameState.currentWordIndex + 1
        });

        gameState.currentWordIndex++;
        document.getElementById('guessInput').value = '';

        if (gameState.currentWordIndex >= 4) {
            setTimeout(() => gameWon(), 500);
        } else {
            updateActiveTargetWord();
            document.getElementById('guessInput').focus();
        }
    } else {
        // SALAH - GANTI GILIRAN
        console.log('❌ Wrong guess! Switching turn...');
        
        // Set giliran saya jadi false
        gameState.isMyTurn = false;
        
        // Beritahu lawan bahwa saya salah
        sendGameData({
            type: 'wrong'
        });
        
        // Update display
        updateTurnDisplay();
        
        // Tampilkan feedback
        const guessInput = document.getElementById('guessInput');
        guessInput.style.borderColor = '#dc3545';
        setTimeout(() => {
            guessInput.style.borderColor = '';
        }, 1000);
    }
}

function handleOpponentTyping(text) {
    const oppTyping = document.getElementById('opponentTyping');
    if (oppTyping) {
        if (text) {
            oppTyping.textContent = `${gameState.opponentName} mengetik: ${text}`;
            oppTyping.style.display = 'block';
        } else {
            oppTyping.textContent = '';
            oppTyping.style.display = 'none';
        }
    }
}

function handleOpponentCorrect(wordIndex) {
    console.log('Opponent guessed correctly:', wordIndex);
    markWordGuessed(wordIndex, false);
    gameState.opponentCurrentWordIndex++;

    if (gameState.opponentCurrentWordIndex >= 4) {
        setTimeout(() => gameLost(), 500);
    }
}

function markWordGuessed(wordIndex, isMyGuess) {
    if (isMyGuess) {
        const targetWord = document.getElementById(`target-word-${wordIndex}`);
        const oppWord = document.getElementById(`opp-word-${wordIndex}`);
        
        if (targetWord && oppWord) {
            targetWord.textContent = gameState.opponentWords[wordIndex];
            targetWord.classList.add('guessed');
            targetWord.classList.remove('active');
            
            oppWord.querySelector('span:first-child').textContent = gameState.opponentWords[wordIndex];
            oppWord.classList.add('guessed');
            oppWord.querySelector('.checkmark').style.display = 'inline';
        }
    } else {
        const myWord = document.getElementById(`my-word-${wordIndex}`);
        if (myWord) {
            myWord.classList.add('guessed');
            myWord.querySelector('.checkmark').style.display = 'inline';
        }
    }
}

function gameWon() {
    console.log('🎉 You won!');
    document.getElementById('winnerText').textContent = '🎉 Anda Menang!';
    showScreen('winnerScreen');
}

function gameLost() {
    console.log('😔 You lost');
    document.getElementById('winnerText').textContent = `😔 ${gameState.opponentName} Menang!`;
    showScreen('winnerScreen');
}

function sendPlayerInfo() {
    sendGameData({
        type: 'player-info',
        name: gameState.playerName
    });
}

function sendGameData(data) {
    if (dataChannel && dataChannel.readyState === 'open') {
        dataChannel.send(JSON.stringify(data));
    } else {
        console.warn('⚠️ Data channel not ready, state:', dataChannel?.readyState);
    }
}

function showScreen(screenId) {
    console.log('Showing screen:', screenId);
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(screenId).classList.add('active');
}