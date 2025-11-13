// Application state
const state = {
  userId: `user-${Math.random().toString(36).substr(2, 9)}`,
  userName: `User${Math.floor(Math.random() * 1000)}`,
  tool: 'brush',
  color: '#000000',
  brushSize: 3,
  users: new Map(),
  cursors: new Map()
};

// Initialize
let canvasManager;
let wsManager;

const colors = ['#000000', '#FF0000', '#00FF00', '#0000FF', '#FFFF00', '#FF00FF', '#00FFFF', '#FFA500', '#800080', '#FFC0CB'];

// Initialize application
async function init() {
  // Setup canvas
  const canvas = document.getElementById('canvas');
  canvasManager = new CanvasManager(canvas);

  // Setup WebSocket
  wsManager = new WebSocketManager(window.location.origin);
  
  // Setup event listeners
  setupCanvasEvents();
  setupToolbarEvents();
  setupWebSocketEvents();

  // Connect to server
  try {
    await wsManager.connect();
    wsManager.emit('user-join', {
      userId: state.userId,
      userName: state.userName,
      color: state.color
    });
    
    document.getElementById('userName').textContent = state.userName;
  } catch (error) {
    console.error('Failed to connect:', error);
    updateConnectionStatus(false);
  }

  // Setup color palette
  setupColorPalette();
}

function setupCanvasEvents() {
  const canvas = document.getElementById('canvas');

  canvas.addEventListener('mousedown', (e) => {
    const pos = canvasManager.getMousePos(e);
    canvasManager.startDrawing(pos.x, pos.y, state.tool, state.color, state.brushSize);
  });

  canvas.addEventListener('mousemove', (e) => {
    const pos = canvasManager.getMousePos(e);
    
    // Send cursor position
    wsManager.emit('cursor', {
      userId: state.userId,
      userName: state.userName,
      x: pos.x,
      y: pos.y
    });

    if (canvasManager.isDrawing) {
      const pathData = canvasManager.draw(pos.x, pos.y, state.tool, state.color, state.brushSize);
      
      // Batch send every 3 points for performance
      if (pathData && pathData.length % 3 === 0) {
        wsManager.emit('draw', {
          userId: state.userId,
          userName: state.userName,
          data: pathData.slice(-3)
        });
      }
    }
  });

  canvas.addEventListener('mouseup', () => {
    const pathData = canvasManager.stopDrawing();
    if (pathData) {
      wsManager.emit('draw-end', {
        userId: state.userId,
        data: pathData
      });
    }
  });

  canvas.addEventListener('mouseleave', () => {
    canvasManager.stopDrawing();
  });
}

function setupToolbarEvents() {
  // Tools
  document.getElementById('brushBtn').addEventListener('click', () => {
    state.tool = 'brush';
    updateToolButtons();
  });

  document.getElementById('eraserBtn').addEventListener('click', () => {
    state.tool = 'eraser';
    updateToolButtons();
  });

  // Brush size
  const sizeSlider = document.getElementById('brushSize');
  sizeSlider.addEventListener('input', (e) => {
    state.brushSize = Number(e.target.value);
    document.getElementById('sizeValue').textContent = `${state.brushSize}px`;
  });

  // Custom color
  document.getElementById('customColor').addEventListener('input', (e) => {
    state.color = e.target.value;
  });

  // Actions
  document.getElementById('undoBtn').addEventListener('click', () => {
    if (canvasManager.undo()) {
      wsManager.emit('undo', { userId: state.userId });
    }
  });

  document.getElementById('redoBtn').addEventListener('click', () => {
    if (canvasManager.redo()) {
      wsManager.emit('redo', { userId: state.userId });
    }
  });

  document.getElementById('clearBtn').addEventListener('click', () => {
    if (confirm('Clear the entire canvas? This will affect all users.')) {
      canvasManager.clear();
      wsManager.emit('clear', { userId: state.userId });
    }
  });

  document.getElementById('downloadBtn').addEventListener('click', () => {
    const link = document.createElement('a');
    link.download = `canvas-${Date.now()}.png`;
    link.href = canvasManager.canvas.toDataURL();
    link.click();
  });
}

function setupWebSocketEvents() {
  // Users list
  wsManager.on('users-list', (users) => {
    users.forEach(user => state.users.set(user.socketId, user));
    updateUsersList();
  });

  wsManager.on('user-joined', (user) => {
    state.users.set(user.socketId, user);
    updateUsersList();
  });

  wsManager.on('user-left', (data) => {
    state.users.delete(data.socketId);
    state.cursors.delete(data.socketId);
    updateUsersList();
    updateCursors();
  });

  // Drawing events
  wsManager.on('draw', (data) => {
    canvasManager.drawRemotePath(data.data);
  });

  wsManager.on('draw-end', (data) => {
    canvasManager.drawRemotePath(data.data);
    canvasManager.saveState();
  });

  // Canvas history (when joining)
  wsManager.on('canvas-history', (operations) => {
    operations.forEach(op => {
      if (op.type === 'draw' || op.type === 'draw-end') {
        canvasManager.drawRemotePath(op.data);
      }
    });
    if (operations.length > 0) {
      canvasManager.saveState();
    }
  });

  // Cursor positions
  wsManager.on('cursor', (data) => {
    state.cursors.set(data.socketId, data);
    updateCursors();
  });

  // Undo/Redo
  wsManager.on('undo', () => {
    canvasManager.undo();
  });

  wsManager.on('redo', () => {
    canvasManager.redo();
  });

  // Clear
  wsManager.on('clear', () => {
    canvasManager.clear();
  });
}

function setupColorPalette() {
  const palette = document.getElementById('colorPalette');
  colors.forEach(color => {
    const btn = document.createElement('button');
    btn.className = 'color-btn';
    btn.style.backgroundColor = color;
    btn.addEventListener('click', () => {
      state.color = color;
      document.querySelectorAll('.color-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
    if (color === state.color) btn.classList.add('active');
    palette.appendChild(btn);
  });
}

function updateToolButtons() {
  document.getElementById('brushBtn').classList.toggle('active', state.tool === 'brush');
  document.getElementById('eraserBtn').classList.toggle('active', state.tool === 'eraser');
  document.getElementById('currentTool').textContent = state.tool;
}

function updateUsersList() {
  const list = document.getElementById('usersList');
  list.innerHTML = '';
  state.users.forEach(user => {
    const div = document.createElement('div');
    div.className = 'user-item';
    div.innerHTML = `
      <div class="user-indicator" style="background: ${user.color}"></div>
      <span>${user.userName}</span>
    `;
    list.appendChild(div);
  });
  document.getElementById('userCount').textContent = state.users.size;
}

function updateCursors() {
  const container = document.getElementById('cursors');
  container.innerHTML = '';
  
  state.cursors.forEach((cursor, socketId) => {
    if (cursor.userId !== state.userId) {
      const div = document.createElement('div');
      div.className = 'cursor';
      div.style.left = `${cursor.x}px`;
      div.style.top = `${cursor.y}px`;
      div.innerHTML = `
        <div class="cursor-dot"></div>
        <div class="cursor-label">${cursor.userName}</div>
      `;
      container.appendChild(div);
    }
  });
}

function updateConnectionStatus(connected) {
  const status = document.getElementById('connectionStatus');
  if (connected) {
    status.className = 'status-connected';
    status.textContent = '● Connected';
  } else {
    status.className = 'status-disconnected';
    status.textContent = '● Disconnected';
  }
}

// Initialize on load
window.addEventListener('load', init);
