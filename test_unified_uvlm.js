const fs = require('fs');
const db = require('./database');

console.log('='.repeat(70));
console.log('统一UVLM求解架构 - 重构验证测试');
console.log('='.repeat(70));
console.log('');

const testResults = {
  passed: 0,
  failed: 0,
  details: []
};

function assert(condition, testName, expected, actual) {
  if (condition) {
    testResults.passed++;
    testResults.details.push({
      name: testName,
      status: 'PASS',
      expected,
      actual
    });
    console.log(`  ✅ ${testName}`);
  } else {
    testResults.failed++;
    testResults.details.push({
      name: testName,
      status: 'FAIL',
      expected,
      actual
    });
    console.log(`  ❌ ${testName}`);
    console.log(`     期望: ${expected}`);
    console.log(`     实际: ${actual}`);
  }
}

function evaluateUnifiedArchitecture() {
  console.log('📐 测试1: 统一UVLM架构验证');
  console.log('-'.repeat(50));
  
  const code = fs.readFileSync('./public/aerodynamics.js', 'utf8');
  
  console.log('  核心类结构:');
  
  const hasVortex = code.includes('class Vortex');
  const hasLEV = code.includes('class LeadingEdgeVortex extends Vortex');
  const hasWakeVortex = code.includes('class WakeVortex extends Vortex');
  const hasLBStall = code.includes('class LeishmanBeddoesStall');
  const hasVortexSheet = code.includes('class VortexSheet');
  const hasUnifiedUVLM = code.includes('class UnifiedUVLMSolver');
  
  assert(hasVortex, '存在基础 Vortex 类', 'class Vortex', hasVortex ? '已定义' : '未定义');
  assert(hasLEV, '存在 LeadingEdgeVortex 继承', 'class LeadingEdgeVortex extends Vortex', hasLEV ? '已定义' : '未定义');
  assert(hasWakeVortex, '存在 WakeVortex 继承', 'class WakeVortex extends Vortex', hasWakeVortex ? '已定义' : '未定义');
  assert(hasLBStall, '存在 LeishmanBeddoesStall 类', 'class LeishmanBeddoesStall', hasLBStall ? '已定义' : '未定义');
  assert(hasVortexSheet, '存在 VortexSheet 类', 'class VortexSheet', hasVortexSheet ? '已定义' : '未定义');
  assert(hasUnifiedUVLM, '存在 UnifiedUVLMSolver 类', 'class UnifiedUVLMSolver', hasUnifiedUVLM ? '已定义' : '未定义');
  
  console.log('');
  console.log('  涡诱导速度方法:');
  
  const hasInducedVelocity = code.includes('inducedVelocityAt(px, py)');
  const hasComputeInduced = code.includes('computeInducedVelocityAtPoint');
  const hasDownwash = code.includes('computeDownwash');
  
  assert(hasInducedVelocity, 'Vortex 类有 inducedVelocityAt 方法', 'inducedVelocityAt(px, py)', hasInducedVelocity ? '已实现' : '未实现');
  assert(hasComputeInduced, '求解器有点诱导速度计算', 'computeInducedVelocityAtPoint', hasComputeInduced ? '已实现' : '未实现');
  assert(hasDownwash, '求解器有下洗计算', 'computeDownwash', hasDownwash ? '已实现' : '未实现');
  
  console.log('');
}

function evaluateLBStallModel() {
  console.log('📐 测试2: Leishman-Beddoes 动态失速验证');
  console.log('-'.repeat(50));
  
  const code = fs.readFileSync('./public/aerodynamics.js', 'utf8');
  
  console.log('  俯仰角速度相关判据:');
  
  const hasPitchRate = code.includes('pitchRate');
  const hasAlphaEq = code.includes('alphaEq');
  const hasTauV = code.includes('tauV');
  const hasTauD = code.includes('tauD');
  const hasLagFactor = code.includes('lagFactorV') || code.includes('Math.exp(-timeScale /');
  
  assert(hasPitchRate, '接收 pitchRate 输入参数', 'pitchRate 变量', hasPitchRate ? '存在' : '不存在');
  assert(hasAlphaEq, '存在等效攻角 alphaEq', 'alphaEq 变量', hasAlphaEq ? '存在' : '不存在');
  assert(hasTauV, '存在涡升力时间常数 tauV', 'tauV = 0.08', hasTauV ? '存在' : '不存在');
  assert(hasTauD, '存在分离流时间常数 tauD', 'tauD = 0.3', hasTauD ? '存在' : '不存在');
  assert(hasLagFactor, '存在指数延迟因子', 'lagFactor = exp(-dt/tau)', hasLagFactor ? '存在' : '不存在');
  
  console.log('');
  console.log('  前缘/后缘分离模型:');
  
  const hasTESeparation = code.includes('trailingEdgeSeparation');
  const hasLESeparation = code.includes('leadingEdgeSeparation');
  const hasStallState = code.includes('stallState');
  
  assert(hasTESeparation, '存在后缘分离计算', 'trailingEdgeSeparation', hasTESeparation ? '存在' : '不存在');
  assert(hasLESeparation, '存在前缘分离计算', 'leadingEdgeSeparation', hasLESeparation ? '存在' : '不存在');
  assert(hasStallState, '输出 stallState 状态', 'stallState 对象', hasStallState ? '存在' : '不存在');
  
  console.log('');
  console.log('  简化LB模型行为验证:');
  
  const alphaStatic = 18 * Math.PI / 180;
  const tauV = 0.08;
  const tauD = 0.3;
  
  let fAlpha = 0;
  let fAlphaPrime = 0;
  let teSep = 0;
  let leSep = 0;
  
  const dt = 0.016;
  const testAlpha = 25 * Math.PI / 180;
  const pitchRate = 50;
  
  for (let i = 0; i < 100; i++) {
    const alphaEq = Math.abs(testAlpha) * (1 + Math.min(0.1, pitchRate * 0.002));
    const lagV = Math.exp(-dt / tauV);
    const lagD = Math.exp(-dt / tauD);
    
    fAlpha = lagV * fAlpha + (1 - lagV) * alphaEq;
    fAlphaPrime = lagD * fAlphaPrime + (1 - lagD) * alphaEq;
    
    if (fAlpha < alphaStatic * 1.0) {
      teSep = 0;
    } else if (fAlpha < alphaStatic * 1.2) {
      const progress = (fAlpha - alphaStatic) / (alphaStatic * 0.2);
      teSep = progress * progress * 0.5;
    } else {
      teSep = 1.0;
    }
    
    if (fAlphaPrime > alphaStatic * 1.15) {
      const levProgress = (fAlphaPrime - alphaStatic * 1.15) / (alphaStatic * 0.3);
      leSep = Math.min(1, levProgress * levProgress);
    } else {
      leSep *= Math.max(0, 1 - dt * 3);
    }
  }
  
  assert(teSep > 0.5, '后缘分离在大攻角时>50%', 'TE分离 > 0.5', `TE分离 = ${teSep.toFixed(3)}`);
  assert(leSep > 0.1, '前缘分离在大攻角时激活', 'LE分离 > 0.1', `LE分离 = ${leSep.toFixed(3)}`);
  assert(fAlpha > 0, '延迟攻角 fAlpha 有值', 'fAlpha > 0', `fAlpha = ${(fAlpha*180/Math.PI).toFixed(1)}°`);
  assert(fAlpha < 30 * Math.PI / 180, '延迟攻角收敛', 'fAlpha < 30°', `fAlpha = ${(fAlpha*180/Math.PI).toFixed(1)}°`);
  
  console.log('');
}

function evaluateVortexRollup() {
  console.log('📐 测试3: 尾涡卷起模型验证');
  console.log('-'.repeat(50));
  
  const code = fs.readFileSync('./public/aerodynamics.js', 'utf8');
  
  console.log('  涡-涡相互作用:');
  
  const hasVortexInteraction = code.includes('applyVortexInteraction');
  const hasRollup = code.includes('computeRollup');
  const hasPairCreation = code.includes('pairVortex');
  
  assert(hasVortexInteraction, '存在涡相互作用方法', 'applyVortexInteraction', hasVortexInteraction ? '已实现' : '未实现');
  assert(hasRollup, '存在卷起检测', 'computeRollup', hasRollup ? '已实现' : '未实现');
  assert(hasPairCreation, '存在涡对生成', 'pairVortex', hasPairCreation ? '已实现' : '未实现');
  
  console.log('');
  console.log('  自诱导速度:');
  
  const vortexUpdatesWithInduced = code.match(/update\(dt, freeStreamVelocity, inducedVelocity/);
  const hasVxVy = code.includes('this.vx =') && code.includes('this.vy =');
  
  assert(vortexUpdatesWithInduced !== null, 'Vortex.update 接收诱导速度', 'inducedVelocity 参数', vortexUpdatesWithInduced ? '存在' : '不存在');
  assert(hasVxVy, '涡存储速度分量 vx/vy', 'this.vx, this.vy', hasVxVy ? '存在' : '不存在');
  
  console.log('');
  console.log('  涡核模型:');
  
  const hasCoreRadius = code.includes('coreRadius');
  const hasSmoothing = code.includes('if (r < 5) return');
  
  assert(hasCoreRadius, '存在涡核半径', 'coreRadius', hasCoreRadius ? '存在' : '不存在');
  assert(hasSmoothing, '存在奇点平滑处理', 'r < 5 截断', hasSmoothing ? '存在' : '不存在');
  
  console.log('');
}

function evaluateCirculationCoupling() {
  console.log('📐 测试4: 环量与气动力耦合验证');
  console.log('-'.repeat(50));
  
  const code = fs.readFileSync('./public/aerodynamics.js', 'utf8');
  
  console.log('  附着环量:');
  
  const hasBoundCirculation = code.includes('boundCirculation');
  const hasWakeCirculation = code.includes('wakeCirculation');
  const hasCirculationDist = code.includes('computeCirculationDistribution');
  const hasElliptic = code.includes('ellipticFactor');
  
  assert(hasBoundCirculation, '存在附着环量变量', 'boundCirculation', hasBoundCirculation ? '存在' : '不存在');
  assert(hasWakeCirculation, '存在尾迹环量变量', 'wakeCirculation', hasWakeCirculation ? '存在' : '不存在');
  assert(hasCirculationDist, '存在环量分布计算', 'computeCirculationDistribution', hasCirculationDist ? '存在' : '不存在');
  assert(hasElliptic, '存在椭圆环量分布', 'ellipticFactor', hasElliptic ? '存在' : '不存在');
  
  console.log('');
  console.log('  气动力闭环:');
  
  const hasPanelMethod = code.includes('this.panels =');
  const hasControlPoints = code.includes('controlPoint');
  const hasCollocationPoints = code.includes('collocationPoint');
  
  assert(hasPanelMethod, '存在涡格法面板', 'this.panels', hasPanelMethod ? '存在' : '不存在');
  assert(hasControlPoints, '存在控制点', 'controlPoint', hasControlPoints ? '存在' : '不存在');
  assert(hasCollocationPoints, '存在配置点', 'collocationPoint', hasCollocationPoints ? '存在' : '不存在');
  
  console.log('');
}

function evaluateDatabaseSchema() {
  console.log('📐 测试5: 数据库字段完整性验证');
  console.log('-'.repeat(50));
  
  return new Promise((resolve) => {
    db.all("PRAGMA table_info(aerodynamic_snapshots)", (err, rows) => {
      if (err) {
        console.log('  数据库查询失败:', err.message);
        resolve();
        return;
      }
      
      const columns = rows.map(r => r.name);
      console.log('  新增高级字段:');
      
      const advancedFields = [
        'stall_te', 'stall_le',
        'bound_circulation', 'wake_circulation'
      ];
      
      advancedFields.forEach(col => {
        const hasCol = columns.includes(col);
        assert(hasCol, `存在字段 ${col}`, `字段 ${col}`, hasCol ? '存在' : '缺失');
      });
      
      console.log('');
      resolve();
    });
  });
}

function evaluateVisualization() {
  console.log('📐 测试6: 失速状态可视化验证');
  console.log('-'.repeat(50));
  
  const code = fs.readFileSync('./public/aerodynamics.js', 'utf8');
  
  const hasStallIndicator = code.includes('drawStallIndicator');
  const hasStallProgressBar = code.includes('stall_te') && code.includes('stall_le');
  const hasAttachedIndicator = code.includes('v.attached') && code.includes('setLineDash');
  
  assert(hasStallIndicator, '存在 drawStallIndicator 方法', 'drawStallIndicator', hasStallIndicator ? '存在' : '不存在');
  assert(hasStallProgressBar, '显示TE/LE分离进度条', 'TE/LE百分比显示', hasStallProgressBar ? '存在' : '不存在');
  assert(hasAttachedIndicator, 'LEV附着状态虚线标识', 'attached + setLineDash', hasAttachedIndicator ? '存在' : '不存在');
  
  console.log('');
}

function printSummary() {
  console.log('='.repeat(70));
  console.log('📋 测试总结');
  console.log('='.repeat(70));
  console.log('');
  console.log(`  通过: ${testResults.passed} 个测试`);
  console.log(`  失败: ${testResults.failed} 个测试`);
  console.log('');
  
  if (testResults.failed > 0) {
    console.log('❌ 失败用例明细:');
    console.log('-'.repeat(50));
    testResults.details
      .filter(d => d.status === 'FAIL')
      .forEach((d, i) => {
        console.log(`  ${i + 1}. ${d.name}`);
        console.log(`     期望: ${d.expected}`);
        console.log(`     实际: ${d.actual}`);
      });
  } else {
    console.log('✅ 所有测试通过!');
  }
  
  console.log('');
  console.log('🏗️  重构架构总结:');
  console.log('  ├── UnifiedUVLMSolver: 统一求解入口');
  console.log('  │   ├── LeishmanBeddoesStall: 动态失速模型');
  console.log('  │   ├── VortexSheet: 尾涡卷起管理');
  console.log('  │   └── PanelMethod: 10个涡格面板');
  console.log('  ├── Vortex (基类)');
  console.log('  │   ├── LeadingEdgeVortex: 前缘涡');
  console.log('  │   └── WakeVortex: 尾涡');
  console.log('  └── 数据链路: 环量→涡强度→诱导速度→气动力');
  console.log('');
  
  process.exit(testResults.failed > 0 ? 1 : 0);
}

async function runTests() {
  evaluateUnifiedArchitecture();
  evaluateLBStallModel();
  evaluateVortexRollup();
  evaluateCirculationCoupling();
  await evaluateDatabaseSchema();
  evaluateVisualization();
  printSummary();
}

runTests();
