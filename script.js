let currentUser = localStorage.getItem('reflexCurrentUser') || '';
let leaderboard = JSON.parse(localStorage.getItem('reflexLeaderboard')) || [];

const loginScreen = document.getElementById('loginScreen');
const menuScreen = document.getElementById('menuScreen');
const gameScreen = document.getElementById('gameScreen');
const resultScreen = document.getElementById('resultScreen');
const leaderboardScreen = document.getElementById('leaderboardScreen');

const usernameInput = document.getElementById('usernameInput');
const loginBtn = document.getElementById('loginBtn');
const playerNameDisplay = document.getElementById('playerNameDisplay');
const startGameBtn = document.getElementById('startGameBtn');
const showLeadersBtn = document.getElementById('showLeadersBtn');
const logoutBtn = document.getElementById('logoutBtn');
const endGameBtn = document.getElementById('endGameBtn');
const backToMenuFromResult = document.getElementById('backToMenuFromResult');
const backToMenuFromLeaders = document.getElementById('backToMenuFromLeaders');
const saveResultBtn = document.getElementById('saveResultBtn');

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const hpSpan = document.getElementById('hpValue');
const scoreSpan = document.getElementById('scoreValue');
const reactionSpan = document.getElementById('reactionValue');

const finalScore = document.getElementById('finalScore');
const finalReaction = document.getElementById('finalReaction');
const finalAccuracy = document.getElementById('finalAccuracy');

let gameRunning = false;
let hp = 100;
let score = 0;
let reactionTimes = [];
let lastReaction = 0;
let hits = 0;
let falseHits = 0;
let animationFrame = null;

let targets = [];
let lastSpawn = 0;

class Target {
    constructor(x, y, type) {
        this.x = x;
        this.y = y;
        this.type = type;
        this.radius = 40;
        this.spawnTime = performance.now();
    }

    update(shrinkSpeed) {
        this.radius -= shrinkSpeed;
        return this.radius > 5;
    }

    draw(ctx) {
        ctx.save();
        if (this.type === 'real') {
            ctx.fillStyle = '#d44';
            ctx.shadowColor = '#d44';
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
            ctx.fill();
        } else {
            ctx.strokeStyle = '#3a6a8a';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
            ctx.setLineDash([3, 6]);
            ctx.stroke();
            ctx.setLineDash([]);
        }
        ctx.restore();
    }

    isClicked(mx, my) {
        let dx = mx - this.x;
        let dy = my - this.y;
        return Math.sqrt(dx*dx + dy*dy) <= this.radius;
    }
}

function showScreen(screenId) {
    document.querySelectorAll('#app > div').forEach(el => el.classList.add('hidden'));
    document.getElementById(screenId).classList.remove('hidden');
}

function updateLeaderboardTable() {
    let tbody = document.getElementById('leaderboardBody');
    tbody.innerHTML = '';
    let sorted = [...leaderboard].sort((a, b) => b.score - a.score).slice(0, 10);
    sorted.forEach(entry => {
        let tr = document.createElement('tr');
        tr.innerHTML = '<td>' + entry.name + '</td><td>' + entry.score + '</td><td>' + entry.reaction + ' ms</td>';
        tbody.appendChild(tr);
    });
}

function saveLeaderboardEntry(name, scoreVal, reactionAvg) {
    leaderboard.push({ name: name, score: scoreVal, reaction: reactionAvg });
    if (leaderboard.length > 20) leaderboard = leaderboard.slice(-20);
    localStorage.setItem('reflexLeaderboard', JSON.stringify(leaderboard));
    updateLeaderboardTable();
}

if (currentUser) {
    showScreen('menuScreen');
    playerNameDisplay.innerText = 'ПРИВЕТ, ' + currentUser + '!';
} else {
    showScreen('loginScreen');
}

loginBtn.addEventListener('click', function() {
    let name = usernameInput.value.trim().toUpperCase();
    currentUser = name;
    localStorage.setItem('reflexCurrentUser', currentUser);
    playerNameDisplay.innerText = 'ПРИВЕТ, ' + currentUser + '!';
    showScreen('menuScreen');
});

logoutBtn.addEventListener('click', function() {
    currentUser = '';
    localStorage.removeItem('reflexCurrentUser');
    usernameInput.value = '';
    showScreen('loginScreen');
});

showLeadersBtn.addEventListener('click', function() {
    updateLeaderboardTable();
    showScreen('leaderboardScreen');
});

backToMenuFromLeaders.addEventListener('click', function() {
    showScreen('menuScreen');
});

backToMenuFromResult.addEventListener('click', function() {
    showScreen('menuScreen');
});

function stopGame() {
    gameRunning = false;
    if (animationFrame) {
        cancelAnimationFrame(animationFrame);
        animationFrame = null;
    }
}

function showResults() {
    let avgReaction = 0;
    if (reactionTimes.length > 0) {
        let sum = 0;
        for (let i = 0; i < reactionTimes.length; i++) {
            sum = sum + reactionTimes[i];
        }
        avgReaction = Math.round(sum / reactionTimes.length);
    }
    
    let totalShots = hits + falseHits;
    let accuracy = 0;
    if (totalShots > 0) {
        accuracy = Math.round((hits / totalShots) * 100);
    }
    
    saveLeaderboardEntry(currentUser, score, avgReaction);
    showScreen('menuScreen');
}

startGameBtn.addEventListener('click', function() {
    canvas.style.background = '#1a1a35';
    
    hp = 100;
    score = 0;
    reactionTimes = [];
    hits = 0;
    falseHits = 0;
    targets = [];
    gameRunning = true;
    lastSpawn = performance.now();
    
    hpSpan.innerText = hp;
    scoreSpan.innerText = score;
    reactionSpan.innerText = '0';
    
    showScreen('gameScreen');
    if (animationFrame) cancelAnimationFrame(animationFrame);
    gameLoop(performance.now());
});

endGameBtn.addEventListener('click', function() {
    stopGame();
    showResults();
});

saveResultBtn.addEventListener('click', function() {
    let avgReaction = 0;
    if (reactionTimes.length > 0) {
        let sum = 0;
        for (let i = 0; i < reactionTimes.length; i++) {
            sum = sum + reactionTimes[i];
        }
        avgReaction = Math.round(sum / reactionTimes.length);
    }
    saveLeaderboardEntry(currentUser, score, avgReaction);
    showScreen('menuScreen');
});

function spawnTarget() {
    let type = Math.random() > 0.6 ? 'decoy' : 'real';
    let x = 80 + Math.random() * (canvas.width - 160);
    let y = 60 + Math.random() * (canvas.height - 120);
    targets.push(new Target(x, y, type));
}

canvas.addEventListener('click', function(e) {
    if (!gameRunning) return;
    
    let rect = canvas.getBoundingClientRect();
    let scaleX = canvas.width / rect.width;
    let scaleY = canvas.height / rect.height;
    let mx = (e.clientX - rect.left) * scaleX;
    let my = (e.clientY - rect.top) * scaleY;
    
    let hit = false;
    for (let i = targets.length - 1; i >= 0; i--) {
        let t = targets[i];
        if (t.isClicked(mx, my)) {
            let now = performance.now();
            let reaction = now - t.spawnTime;
            
            if (t.type === 'real') {
                score = score + 10;
                hp = Math.min(100, hp + 2);
                reactionTimes.push(reaction);
                lastReaction = Math.round(reaction);
                hits = hits + 1;
                reactionSpan.innerText = lastReaction;
            } else {
                hp = Math.max(0, hp - 20);
                falseHits = falseHits + 1;
            }
            
            targets.splice(i, 1);
            hit = true;
            break;
        }
    }
    
    scoreSpan.innerText = score;
    hpSpan.innerText = hp;
    
    if (hp <= 0) {
        stopGame();
        showResults();
    }
});

function gameLoop(now) {
    if (!gameRunning) return;
    
    let shrinkSpeed = 0.12;
    
    if (now - lastSpawn > 450) {
        if (targets.length < 10) {
            spawnTarget();
        }
        lastSpawn = now;
    }
    
    for (let i = targets.length - 1; i >= 0; i--) {
        let t = targets[i];
        let alive = t.update(shrinkSpeed);
        if (!alive) {
            if (t.type === 'real') {
                hp = Math.max(0, hp - 10);
                hpSpan.innerText = hp;
                if (hp <= 0) {
                    stopGame();
                    showResults();
                    return;
                }
            }
            targets.splice(i, 1);
        }
    }
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    ctx.strokeStyle = '#5566aa';
    ctx.lineWidth = 1;
    ctx.setLineDash([10, 20]);
    ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
    ctx.setLineDash([]);
    
    for (let j = 0; j < targets.length; j++) {
        targets[j].draw(ctx);
    }
    
    animationFrame = requestAnimationFrame(gameLoop);
}

window.addEventListener('load', function() {
    updateLeaderboardTable();
});
