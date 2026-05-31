const canvas = document.getElementById('simulationCanvas');
const simulation = new FlappingWingSimulation(canvas);

const frequencySlider = document.getElementById('frequency');
const pitchAngleSlider = document.getElementById('pitchAngle');
const amplitudeSlider = document.getElementById('amplitude');
const velocitySlider = document.getElementById('velocity');

const frequencyValue = document.getElementById('frequencyValue');
const pitchAngleValue = document.getElementById('pitchAngleValue');
const amplitudeValue = document.getElementById('amplitudeValue');
const velocityValue = document.getElementById('velocityValue');

const liftValue = document.getElementById('liftValue');
const thrustValue = document.getElementById('thrustValue');
const dragValue = document.getElementById('dragValue');
const aoaValue = document.getElementById('aoaValue');
const vortexCount = document.getElementById('vortexCount');

const saveBtn = document.getElementById('saveBtn');
const toggleBtn = document.getElementById('toggleBtn');
const historyBtn = document.getElementById('historyBtn');
const resetBtn = document.getElementById('resetBtn');

const statusIndicator = document.getElementById('statusIndicator');
const statusText = document.getElementById('statusText');

let lastTime = 0;
let snapshotInterval = 0;
const SNAPSHOT_RATE = 0.1;

let coefficientSeriesData = [];
const COEFFICIENT_SAMPLE_RATE = 0.02;
let coefficientSampleInterval = 0;
const MAX_SERIES_LENGTH = 1000;
let isRecordingSeries = false;

function updateSliderDisplays() {
  frequencyValue.textContent = parseFloat(frequencySlider.value).toFixed(1);
  pitchAngleValue.textContent = pitchAngleSlider.value;
  amplitudeValue.textContent = amplitudeSlider.value;
  velocityValue.textContent = parseFloat(velocitySlider.value).toFixed(1);
}

frequencySlider.addEventListener('input', (e) => {
  simulation.setFrequency(parseFloat(e.target.value));
  updateSliderDisplays();
});

pitchAngleSlider.addEventListener('input', (e) => {
  simulation.setPitchAngle(parseFloat(e.target.value));
  updateSliderDisplays();
});

amplitudeSlider.addEventListener('input', (e) => {
  simulation.setAmplitude(parseFloat(e.target.value));
  updateSliderDisplays();
});

velocitySlider.addEventListener('input', (e) => {
  simulation.setFreeStreamVelocity(parseFloat(e.target.value));
  updateSliderDisplays();
});

function updateAeroDataDisplay() {
  const data = simulation.getAerodynamicData();
  liftValue.textContent = data.lift.toFixed(3);
  thrustValue.textContent = data.thrust.toFixed(3);
  dragValue.textContent = data.drag.toFixed(3);
  aoaValue.textContent = data.angleOfAttack.toFixed(2);
  vortexCount.textContent = data.vortexCount;
}

async function saveParameters() {
  const params = simulation.getParameters();
  try {
    const response = await fetch('/api/parameters', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        frequency: params.frequency,
        pitch_angle: params.pitchAngle,
        amplitude: params.amplitude,
        chord_length: params.chordLength
      })
    });
    const result = await response.json();
    simulation.paramId = result.id;
    showNotification('参数已保存，ID: ' + result.id, 'success');
  } catch (error) {
    showNotification('保存失败: ' + error.message, 'error');
  }
}

async function saveSnapshot() {
  if (!simulation.paramId) return;
  
  const data = simulation.getAerodynamicData();
  try {
    await fetch('/api/snapshots', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        param_id: simulation.paramId,
        time: simulation.time,
        lift: data.lift,
        thrust: data.thrust,
        drag: data.drag,
        angle_of_attack: data.angleOfAttack,
        vortex_count: data.vortexCount,
        cl: data.cl,
        cd: data.cd,
        ct: data.ct,
        total_vorticity: data.total_vorticity,
        lev_vorticity: data.lev_vorticity,
        wake_vorticity: data.wake_vorticity,
        near_field_vorticity: data.near_field_vorticity,
        max_vorticity: data.max_vorticity,
        lev_count: data.lev_count,
        wake_count: data.wake_count,
        stall_te: data.stall_te,
        stall_le: data.stall_le,
        bound_circulation: data.bound_circulation,
        wake_circulation: data.wake_circulation
      })
    });
  } catch (error) {
    console.error('保存快照失败:', error);
  }
}

function sampleCoefficientData() {
  if (!isRecordingSeries) return;
  
  const data = simulation.getAerodynamicData();
  coefficientSeriesData.push({
    time: simulation.time,
    cl: data.cl,
    cd: data.cd,
    ct: data.ct,
    alpha: data.angleOfAttack,
    stall_te: data.stall_te,
    stall_le: data.stall_le
  });
  
  if (coefficientSeriesData.length > MAX_SERIES_LENGTH) {
    coefficientSeriesData.shift();
  }
}

async function saveCoefficientSeries() {
  if (!simulation.paramId || coefficientSeriesData.length === 0) {
    showNotification('请先保存参数并记录数据', 'error');
    return;
  }
  
  try {
    const response = await fetch('/api/coefficient-series', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        param_id: simulation.paramId,
        series: coefficientSeriesData
      })
    });
    const result = await response.json();
    
    if (result.success) {
      showNotification(`系数时间序列已保存 (${result.count}个数据点)`, 'success');
    }
  } catch (error) {
    showNotification('保存系数序列失败: ' + error.message, 'error');
  }
}

async function loadCoefficientSeries(paramId) {
  try {
    const response = await fetch(`/api/coefficient-series/${paramId}`);
    const series = await response.json();
    return series;
  } catch (error) {
    console.error('加载系数序列失败:', error);
    return null;
  }
}

function toggleRecording() {
  isRecordingSeries = !isRecordingSeries;
  const recordBtn = document.getElementById('recordBtn');
  
  if (isRecordingSeries) {
    coefficientSeriesData = [];
    recordBtn.textContent = '⏹ 停止记录';
    recordBtn.style.background = 'linear-gradient(135deg, #ff6b6b, #ee5a5a)';
    showNotification('开始记录系数时间序列', 'info');
  } else {
    recordBtn.textContent = '⏺ 记录序列';
    recordBtn.style.background = 'linear-gradient(135deg, #00d4ff, #7b2cbf)';
    showNotification(`停止记录，共${coefficientSeriesData.length}个数据点`, 'info');
  }
}

saveBtn.addEventListener('click', saveParameters);
document.getElementById('recordBtn').addEventListener('click', toggleRecording);
document.getElementById('saveSeriesBtn').addEventListener('click', saveCoefficientSeries);

toggleBtn.addEventListener('click', () => {
  simulation.isRunning = !simulation.isRunning;
  if (simulation.isRunning) {
    statusIndicator.className = 'status-indicator status-running';
    statusText.textContent = '模拟运行中';
    toggleBtn.textContent = '暂停';
  } else {
    statusIndicator.className = 'status-indicator status-stopped';
    statusText.textContent = '模拟已暂停';
    toggleBtn.textContent = '继续';
  }
});

resetBtn.addEventListener('click', () => {
  simulation.time = 0;
  simulation.vortices = [];
  simulation.leadingEdgeVortices = [];
  simulation.wakeVortices = [];
  simulation.paramId = null;
  
  frequencySlider.value = 3;
  pitchAngleSlider.value = 5;
  amplitudeSlider.value = 30;
  velocitySlider.value = 8;
  
  simulation.setFrequency(3);
  simulation.setPitchAngle(5);
  simulation.setAmplitude(30);
  simulation.setFreeStreamVelocity(8);
  
  updateSliderDisplays();
  showNotification('模拟已重置', 'info');
});

historyBtn.addEventListener('click', showHistoryModal);

function showNotification(message, type = 'info') {
  const notification = document.createElement('div');
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 15px 25px;
    border-radius: 8px;
    color: white;
    font-weight: bold;
    z-index: 1000;
    animation: slideIn 0.3s ease;
    box-shadow: 0 4px 15px rgba(0, 0, 0, 0.3);
  `;
  
  if (type === 'success') {
    notification.style.background = 'linear-gradient(135deg, #00ff88, #00cc6a)';
  } else if (type === 'error') {
    notification.style.background = 'linear-gradient(135deg, #ff6b6b, #ee5a5a)';
  } else {
    notification.style.background = 'linear-gradient(135deg, #00d4ff, #7b2cbf)';
  }
  
  notification.textContent = message;
  document.body.appendChild(notification);
  
  setTimeout(() => {
    notification.style.animation = 'slideOut 0.3s ease';
    setTimeout(() => notification.remove(), 300);
  }, 2000);
}

async function showHistoryModal() {
  try {
    const response = await fetch('/api/parameters');
    const params = await response.json();
    
    const modal = document.createElement('div');
    modal.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0, 0, 0, 0.8);
      display: flex;
      justify-content: center;
      align-items: center;
      z-index: 1000;
      animation: fadeIn 0.3s ease;
    `;
    
    const content = document.createElement('div');
    content.style.cssText = `
      background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
      border-radius: 12px;
      padding: 30px;
      max-width: 800px;
      max-height: 80vh;
      overflow-y: auto;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
      border: 1px solid rgba(0, 212, 255, 0.3);
    `;
    
    let html = `
      <h2 style="color: #00d4ff; margin-bottom: 20px; font-size: 1.5rem;">📊 历史参数记录</h2>
      <table style="width: 100%; border-collapse: collapse;">
        <thead>
          <tr style="border-bottom: 2px solid #00d4ff;">
            <th style="padding: 10px; text-align: left; color: #7b2cbf;">ID</th>
            <th style="padding: 10px; text-align: left; color: #7b2cbf;">频率(Hz)</th>
            <th style="padding: 10px; text-align: left; color: #7b2cbf;">俯仰角(°)</th>
            <th style="padding: 10px; text-align: left; color: #7b2cbf;">幅度(°)</th>
            <th style="padding: 10px; text-align: left; color: #7b2cbf;">时间</th>
            <th style="padding: 10px; text-align: left; color: #7b2cbf;">操作</th>
          </tr>
        </thead>
        <tbody>
    `;
    
    if (params.length === 0) {
      html += `<tr><td colspan="6" style="padding: 20px; text-align: center; color: #aaa;">暂无历史记录</td></tr>`;
    } else {
      params.forEach(p => {
        html += `
          <tr style="border-bottom: 1px solid rgba(255,255,255,0.1);">
            <td style="padding: 10px; color: #fff;">${p.id}</td>
            <td style="padding: 10px; color: #00d4ff;">${p.frequency.toFixed(1)}</td>
            <td style="padding: 10px; color: #00d4ff;">${p.pitch_angle.toFixed(1)}</td>
            <td style="padding: 10px; color: #00d4ff;">${p.amplitude.toFixed(1)}</td>
            <td style="padding: 10px; color: #aaa; font-size: 0.8rem;">${new Date(p.created_at).toLocaleString()}</td>
            <td style="padding: 10px;">
              <button class="load-btn" data-id="${p.id}" data-freq="${p.frequency}" data-pitch="${p.pitch_angle}" 
                data-amp="${p.amplitude}" style="
                padding: 5px 10px;
                background: linear-gradient(135deg, #00d4ff, #7b2cbf);
                border: none;
                border-radius: 4px;
                color: white;
                cursor: pointer;
                font-size: 0.8rem;
              ">加载</button>
            </td>
          </tr>
        `;
      });
    }
    
    html += `
        </tbody>
      </table>
      <button id="closeModal" style="
        margin-top: 20px;
        padding: 10px 30px;
        background: #2a3f5f;
        border: none;
        border-radius: 8px;
        color: white;
        cursor: pointer;
        font-size: 1rem;
        float: right;
      ">关闭</button>
      <div style="clear: both;"></div>
    `;
    
    content.innerHTML = html;
    modal.appendChild(content);
    document.body.appendChild(modal);
    
    content.querySelectorAll('.load-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const freq = parseFloat(btn.dataset.freq);
        const pitch = parseFloat(btn.dataset.pitch);
        const amp = parseFloat(btn.dataset.amp);
        
        frequencySlider.value = freq;
        pitchAngleSlider.value = pitch;
        amplitudeSlider.value = amp;
        
        simulation.setFrequency(freq);
        simulation.setPitchAngle(pitch);
        simulation.setAmplitude(amp);
        simulation.paramId = parseInt(btn.dataset.id);
        
        updateSliderDisplays();
        document.body.removeChild(modal);
        showNotification('参数已加载', 'success');
      });
    });
    
    content.querySelector('#closeModal').addEventListener('click', () => {
      document.body.removeChild(modal);
    });
    
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        document.body.removeChild(modal);
      }
    });
    
  } catch (error) {
    showNotification('加载历史失败: ' + error.message, 'error');
  }
}

function animate(currentTime) {
  const dt = Math.min((currentTime - lastTime) / 1000, 0.05);
  lastTime = currentTime;
  
  simulation.update(dt);
  simulation.draw();
  updateAeroDataDisplay();
  
  snapshotInterval += dt;
  if (snapshotInterval >= SNAPSHOT_RATE) {
    saveSnapshot();
    snapshotInterval = 0;
  }
  
  coefficientSampleInterval += dt;
  if (coefficientSampleInterval >= COEFFICIENT_SAMPLE_RATE) {
    sampleCoefficientData();
    coefficientSampleInterval = 0;
  }
  
  requestAnimationFrame(animate);
}

const style = document.createElement('style');
style.textContent = `
  @keyframes slideIn {
    from { transform: translateX(100%); opacity: 0; }
    to { transform: translateX(0); opacity: 1; }
  }
  @keyframes slideOut {
    from { transform: translateX(0); opacity: 1; }
    to { transform: translateX(100%); opacity: 0; }
  }
  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }
`;
document.head.appendChild(style);

updateSliderDisplays();
requestAnimationFrame(animate);
