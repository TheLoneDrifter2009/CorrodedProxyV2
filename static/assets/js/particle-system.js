// 3D Particle System with Grouping Behavior
class ParticleSystem3D {
  constructor() {
    this.canvas = null;
    this.ctx = null;
    this.particles = [];
    this.animationId = null;
    this.isActive = false;
    this.particleCount = 150;
    
    this.init();
  }

  init() {
    this.createCanvas();
    this.createParticles();
    this.hideExistingParticles();
    this.setupThemeListener();
    this.start();
  }

  setupThemeListener() {
    // Listen for theme changes
    const observer = new MutationObserver(() => {
      this.updateParticleColors();
    });
    
    // Observe changes to theme stylesheets
    observer.observe(document.head, { 
      childList: true, 
      subtree: true,
      attributes: true,
      attributeFilter: ['href']
    });
    
    // Also listen for localStorage changes
    window.addEventListener('storage', (e) => {
      if (e.key === 'theme') {
        this.updateParticleColors();
      }
    });
  }

  updateParticleColors() {
    // Update all particle colors when theme changes
    this.particles.forEach(particle => {
      particle.color = this.getRandomColor();
    });
  }

  hideExistingParticles() {
    // Hide existing particles-js canvas
    const existingParticles = document.querySelector('.particles-js-canvas-el');
    if (existingParticles) {
      existingParticles.style.display = 'none';
    }
    
    // Set body attribute for CSS targeting
    document.body.setAttribute('data-audio-visualizer', 'true');
  }

  createCanvas() {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'audio-visualizer-canvas';
    this.canvas.style.position = 'fixed';
    this.canvas.style.top = '0';
    this.canvas.style.left = '0';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.pointerEvents = 'none';
    this.canvas.style.zIndex = '1';
    this.canvas.style.opacity = '0';
    this.canvas.style.transition = 'opacity 0.5s ease-in-out';
    
    this.ctx = this.canvas.getContext('2d');
    this.resizeCanvas();
    
    window.addEventListener('resize', () => this.resizeCanvas());
    document.body.appendChild(this.canvas);
    
    // Fade in after a short delay
    setTimeout(() => {
      this.canvas.style.opacity = '0.8';
    }, 100);
  }

  resizeCanvas() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  createParticles() {
    this.particles = [];
    
    for (let i = 0; i < this.particleCount; i++) {
      this.particles.push({
        x: Math.random() * this.canvas.width,
        y: Math.random() * this.canvas.height,
        vx: (Math.random() - 0.5) * 2, // Random horizontal velocity
        vy: (Math.random() - 0.5) * 2, // Random vertical velocity
        radius: Math.random() * 3 + 2,
        color: this.getRandomColor()
      });
    }
  }

  getRandomColor() {
    const currentTheme = localStorage.getItem('theme') || 'Default';
    
    if (currentTheme === 'Inverted') {
      // Dark theme colors for light background
      const colors = [
        'rgba(0, 0, 0, 0.6)',
        'rgba(51, 51, 51, 0.6)',
        'rgba(85, 85, 85, 0.6)',
        'rgba(119, 119, 119, 0.6)',
        'rgba(170, 170, 170, 0.6)'
      ];
      return colors[Math.floor(Math.random() * colors.length)];
    } else {
      // Default theme - green only colors for dark background
      const colors = [
        'rgba(76, 175, 80, 0.8)',
        'rgba(56, 142, 60, 0.8)',
        'rgba(104, 159, 56, 0.8)',
        'rgba(129, 199, 132, 0.8)',
        'rgba(27, 94, 32, 0.8)'
      ];
      return colors[Math.floor(Math.random() * colors.length)];
    }
  }

  updateParticles() {
    this.particles.forEach(particle => {
      // Add random movement
      particle.vx += (Math.random() - 0.5) * 0.2;
      particle.vy += (Math.random() - 0.5) * 0.2;
      
      // Apply velocity damping
      particle.vx *= 0.98;
      particle.vy *= 0.98;
      
      // Update position
      particle.x += particle.vx;
      particle.y += particle.vy;
      
      // Bounce off walls
      if (particle.x < particle.radius || particle.x > this.canvas.width - particle.radius) {
        particle.vx *= -0.8;
        particle.x = Math.max(particle.radius, Math.min(this.canvas.width - particle.radius, particle.x));
      }
      
      if (particle.y < particle.radius || particle.y > this.canvas.height - particle.radius) {
        particle.vy *= -0.8;
        particle.y = Math.max(particle.radius, Math.min(this.canvas.height - particle.radius, particle.y));
      }
    });
  }

  draw() {
    // Get theme background color for fade effect
    const currentTheme = localStorage.getItem('theme') || 'Default';
    let fadeColor = 'rgba(0, 0, 0, 0.1)'; // Default for dark theme
    
    if (currentTheme === 'Inverted') {
      fadeColor = 'rgba(255, 255, 255, 0.05)'; // Light fade for light theme
    }
    
    // Clear canvas with fade effect
    this.ctx.fillStyle = fadeColor;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    
    // Draw particles
    this.particles.forEach(particle => {
      this.ctx.beginPath();
      this.ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
      this.ctx.fillStyle = particle.color;
      this.ctx.fill();
      
      // Add glow effect for larger particles
      if (particle.radius > 3) {
        this.ctx.shadowBlur = 10;
        this.ctx.shadowColor = particle.color;
        this.ctx.fill();
        this.ctx.shadowBlur = 0;
      }
    });
    
    // Draw connections between nearby particles
    this.drawConnections();
  }

  drawConnections() {
    const connectionDistance = 100;
    
    for (let i = 0; i < this.particles.length; i++) {
      for (let j = i + 1; j < this.particles.length; j++) {
        const p1 = this.particles[i];
        const p2 = this.particles[j];
        const distance = Math.sqrt(
          Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2)
        );
        
        if (distance < connectionDistance) {
          const opacity = (1 - distance / connectionDistance) * 0.3;
          this.ctx.beginPath();
          this.ctx.moveTo(p1.x, p1.y);
          this.ctx.lineTo(p2.x, p2.y);
          this.ctx.strokeStyle = `rgba(76, 175, 80, ${opacity})`;
          this.ctx.lineWidth = 0.5;
          this.ctx.stroke();
        }
      }
    }
  }

  animate() {
    if (!this.isActive) return;
    
    this.updateParticles();
    this.draw();
    
    this.animationId = requestAnimationFrame(() => this.animate());
  }

  start() {
    this.isActive = true;
    this.animate();
  }

  stop() {
    this.isActive = false;
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
    }
    
    // Fade out before removing
    if (this.canvas) {
      this.canvas.style.opacity = '0';
      setTimeout(() => {
        if (this.canvas && this.canvas.parentNode) {
          this.canvas.parentNode.removeChild(this.canvas);
        }
      }, 500); // Wait for fade out transition
    }
    
    // Restore existing particles
    const existingParticles = document.querySelector('.particles-js-canvas-el');
    if (existingParticles) {
      existingParticles.style.display = 'block';
    }
    
    // Remove body attribute
    document.body.removeAttribute('data-audio-visualizer');
  }
}

// Global instance
let particleSystemInstance = null;

// Initialize function called from settings
function initAudioVisualizer() {
  if (!particleSystemInstance) {
    particleSystemInstance = new ParticleSystem3D();
  }
}

// Stop function called from settings
function stopAudioVisualizer() {
  if (particleSystemInstance) {
    particleSystemInstance.stop();
    particleSystemInstance = null;
  }
}

// Update visualizer colors when theme changes
function updateVisualizerTheme() {
  if (particleSystemInstance) {
    particleSystemInstance.updateParticleColors();
  }
}

// Auto-start if setting is enabled
document.addEventListener('DOMContentLoaded', () => {
  if (localStorage.getItem('particle-system') === 'true') {
    setTimeout(() => initAudioVisualizer(), 1000);
  }
});

// Hook into existing theme change function
const originalThemeChange = window.themeChange;
if (typeof originalThemeChange === 'function') {
  window.themeChange = function(themeName) {
    originalThemeChange(themeName);
    updateVisualizerTheme();
  };
}
