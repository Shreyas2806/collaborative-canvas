class CanvasManager {
  constructor(canvasElement) {
    this.canvas = canvasElement;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    
    this.isDrawing = false;
    this.lastPos = { x: 0, y: 0 };
    this.currentPath = [];
    
    // Initialize white background
    this.ctx.fillStyle = 'white';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    
    // History for undo/redo
    this.history = [];
    this.historyIndex = -1;
    this.saveState();
  }

  saveState() {
    const imageData = this.canvas.toDataURL();
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push(imageData);
    this.historyIndex++;
    
    // Limit history size
    if (this.history.length > 50) {
      this.history.shift();
      this.historyIndex--;
    }
  }

  restoreState(index) {
    if (index < 0 || index >= this.history.length) return;
    
    const img = new Image();
    img.onload = () => {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.ctx.drawImage(img, 0, 0);
    };
    img.src = this.history[index];
    this.historyIndex = index;
  }

  undo() {
    if (this.historyIndex > 0) {
      this.restoreState(this.historyIndex - 1);
      return true;
    }
    return false;
  }

  redo() {
    if (this.historyIndex < this.history.length - 1) {
      this.restoreState(this.historyIndex + 1);
      return true;
    }
    return false;
  }

  startDrawing(x, y, tool, color, size) {
    this.isDrawing = true;
    this.lastPos = { x, y };
    this.currentPath = [{ x, y, tool, color, size }];
  }

  draw(x, y, tool, color, size) {
    if (!this.isDrawing) return;

    this.ctx.beginPath();
    this.ctx.moveTo(this.lastPos.x, this.lastPos.y);
    this.ctx.lineTo(x, y);
    
    if (tool === 'eraser') {
      this.ctx.globalCompositeOperation = 'destination-out';
      this.ctx.lineWidth = size * 2;
      this.ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      this.ctx.globalCompositeOperation = 'source-over';
      this.ctx.lineWidth = size;
      this.ctx.strokeStyle = color;
    }
    
    this.ctx.stroke();
    this.currentPath.push({ x, y, tool, color, size });
    this.lastPos = { x, y };
    
    return this.currentPath.slice();
  }

  stopDrawing() {
    if (this.isDrawing) {
      this.isDrawing = false;
      this.saveState();
      const path = this.currentPath.slice();
      this.currentPath = [];
      return path;
    }
    return null;
  }

  // Draw path from another user
  drawRemotePath(pathData) {
    if (!pathData || pathData.length < 2) return;

    for (let i = 1; i < pathData.length; i++) {
      const prev = pathData[i - 1];
      const curr = pathData[i];
      
      this.ctx.beginPath();
      this.ctx.moveTo(prev.x, prev.y);
      this.ctx.lineTo(curr.x, curr.y);
      
      if (curr.tool === 'eraser') {
        this.ctx.globalCompositeOperation = 'destination-out';
        this.ctx.lineWidth = curr.size * 2;
        this.ctx.strokeStyle = 'rgba(0,0,0,1)';
      } else {
        this.ctx.globalCompositeOperation = 'source-over';
        this.ctx.lineWidth = curr.size;
        this.ctx.strokeStyle = curr.color;
      }
      
      this.ctx.stroke();
    }
  }

  clear() {
    this.ctx.fillStyle = 'white';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.saveState();
  }

  getMousePos(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  }
}
