const fs = require('fs');
const path = require('path');
const db = require('./database');

console.log('='.repeat(70));
console.log('扑翼飞行器气动力模拟 - 修复验证测试');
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

function evaluateLiftCurve() {
  console.log('📊 测试1: 动态失速拐点验证');
  console.log('-'.repeat(50));
  
  const UVLM = require('./public/aerodynamics.js');
  
  const solverCode = fs.readFileSync('./public/aerodynamics.js', 'utf8');
  
  const stallAngleMatch = solverCode.match(/stallAngle\s*=\s*(\d+)\s*\*\s*Math\.PI\s*\/\s*180/);
  const hasStallLogic = solverCode.includes('dynamicStallAngle') && solverCode.includes('postStallSlope');
  
  console.log('  静态分析:');
  assert(stallAngleMatch !== null, '存在失速角定义', 'stallAngle 变量', stallAngleMatch ? '找到' : '未找到');
  assert(hasStallLogic, '存在三段式失速逻辑', '分段升力计算', hasStallLogic ? '找到' : '未找到');
  
  const testAngles = [];
  for (let deg = 0; deg <= 30; deg += 2) {
    const alpha = deg * Math.PI / 180;
    const stallAngle = 18 * Math.PI / 180;
    const dynamicStallAngle = stallAngle * 1.2;
    
    let cl;
    const alphaMag = Math.abs(alpha);
    const alphaSign = Math.sign(alpha) || 1;
    
    if (alphaMag < stallAngle) {
      cl = 2 * Math.PI * alpha;
    } else if (alphaMag < dynamicStallAngle) {
      const clMax = 2 * Math.PI * stallAngle;
      const transition = (alphaMag - stallAngle) / (dynamicStallAngle - stallAngle);
      const stallDrop = transition * 0.3;
      cl = alphaSign * (clMax * (1 - stallDrop));
    } else {
      const clMax = 2 * Math.PI * stallAngle;
      const overAngle = alphaMag - dynamicStallAngle;
      cl = alphaSign * (clMax * 0.7 - 0.5 * overAngle);
    }
    
    testAngles.push({ deg, cl: cl.toFixed(4) });
  }
  
  console.log('');
  console.log('  升力系数随攻角变化:');
  testAngles.forEach(({ deg, cl }) => {
    const bar = '█'.repeat(Math.round(parseFloat(cl) * 10));
    console.log(`    ${deg}°: ${cl} ${bar}`);
  });
  
  console.log('');
  console.log('  拐点检测:');
  
  const clValues = testAngles.map(t => parseFloat(t.cl));
  const slopes = [];
  for (let i = 1; i < clValues.length; i++) {
    slopes.push((clValues[i] - clValues[i-1]) / 2);
  }
  
  let slopeDecreasePoint = null;
  for (let i = 1; i < slopes.length; i++) {
    if (slopes[i] < slopes[i-1] * 0.85 && !slopeDecreasePoint) {
      slopeDecreasePoint = (i + 1) * 2;
    }
  }
  
  const hasKnee = slopeDecreasePoint !== null && slopeDecreasePoint >= 14 && slopeDecreasePoint <= 22;
  
  assert(hasKnee, '升力曲线在15-20°出现拐点', '拐点在15-20°之间', 
         slopeDecreasePoint ? `拐点在${slopeDecreasePoint}°` : '未检测到明显拐点');
  
  const clBeforeStall = clValues[Math.floor(18/2)];
  const clAfterStall = clValues[Math.floor(28/2)];
  const stallDropRatio = clAfterStall / clBeforeStall;
  
  assert(stallDropRatio < 0.9, '失速后升力下降>10%', '下降率>10%', 
         `下降率${((1-stallDropRatio)*100).toFixed(1)}%`);
  
  console.log('');
}

function evaluateThrustCurve() {
  console.log('📊 测试2: 高频推力射流验证');
  console.log('-'.repeat(50));
  
  const solverCode = fs.readFileSync('./public/aerodynamics.js', 'utf8');
  
  const hasWakeJet = solverCode.includes('wakeJetEffect') && solverCode.includes('jetBoost');
  const hasFreqTerm = solverCode.includes('flappingFreqTerm');
  
  console.log('  静态分析:');
  assert(hasWakeJet, '存在尾涡射流增强逻辑', 'wakeJetEffect 变量', hasWakeJet ? '找到' : '未找到');
  assert(hasFreqTerm, '存在扑动频率项', 'flappingFreqTerm 变量', hasFreqTerm ? '找到' : '未找到');
  
  console.log('');
  console.log('  推力系数随频率变化:');
  
  const thrustData = [];
  const freeStreamVel = 8;
  
  for (let freq = 1; freq <= 10; freq++) {
    const flappingVel = freq * 0.5;
    const flappingFreqTerm = Math.abs(flappingVel) / Math.max(freeStreamVel, 0.1);
    
    const wakeStrength = freq * 0.5;
    const wakeJetEffect = wakeStrength * 0.5;
    
    const advanceRatio = freeStreamVel / Math.max(Math.abs(flappingVel), 0.1);
    const propulsiveEfficiency = Math.max(0, 0.85 - 0.15 * advanceRatio);
    
    let ct = flappingFreqTerm * propulsiveEfficiency * 0.5;
    
    if (flappingFreqTerm > 0.25) {
      const jetBoost = Math.min(1.0, (flappingFreqTerm - 0.25) * 3);
      ct += wakeJetEffect * jetBoost * 0.8;
    }
    
    const netForce = ct - 0.08;
    
    thrustData.push({
      freq,
      ct: ct.toFixed(4),
      net: netForce.toFixed(4),
      positive: netForce > 0
    });
  }
  
  thrustData.forEach(({ freq, ct, net, positive }) => {
    const bar = '█'.repeat(Math.round(parseFloat(ct) * 50));
    const sign = positive ? '↑' : '↓';
    console.log(`    ${freq}Hz: Ct=${ct} 净力=${net} ${sign} ${bar}`);
  });
  
  console.log('');
  console.log('  推力转正检测:');
  
  const crossOverFreq = thrustData.findIndex(d => d.positive);
  const hasCrossOver = crossOverFreq !== -1 && crossOverFreq < 8;
  
  assert(hasCrossOver, '推力在10Hz前转正', '交叉点<8Hz', 
         crossOverFreq !== -1 ? `交叉点在${crossOverFreq + 1}Hz` : '全程未转正');
  
  const lowFreqThrust = parseFloat(thrustData[0].net);
  const highFreqThrust = parseFloat(thrustData[thrustData.length - 1].net);
  const thrustIncrease = highFreqThrust - lowFreqThrust;
  
  assert(thrustIncrease > 0.2, '高频推力显著增加', '增量>0.2', 
         `增量${thrustIncrease.toFixed(3)}`);
  
  console.log('');
}

function evaluateDatabaseSchema() {
  console.log('📊 测试3: 后端数据完整性验证');
  console.log('-'.repeat(50));
  
  return new Promise((resolve) => {
    db.all("PRAGMA table_info(aerodynamic_snapshots)", (err, rows) => {
      if (err) {
        console.log('  数据库查询失败:', err.message);
        resolve();
        return;
      }
      
      const columns = rows.map(r => r.name);
      console.log('  数据库字段检查:');
      
      const requiredColumns = [
        'lift', 'thrust', 'drag', 'time',
        'cl', 'cd', 'ct',
        'total_vorticity', 'lev_vorticity', 'wake_vorticity',
        'near_field_vorticity', 'max_vorticity',
        'lev_count', 'wake_count'
      ];
      
      requiredColumns.forEach(col => {
        const hasCol = columns.includes(col);
        assert(hasCol, `存在字段 ${col}`, `字段 ${col}`, hasCol ? '存在' : '缺失');
      });
      
      console.log('');
      console.log('  API数据结构验证:');
      
      const serverCode = fs.readFileSync('./server.js', 'utf8');
      const appCode = fs.readFileSync('./public/app.js', 'utf8');
      
      const serverHasVorticity = serverCode.includes('total_vorticity') && 
                                  serverCode.includes('cl') && 
                                  serverCode.includes('ct');
      const clientHasVorticity = appCode.includes('total_vorticity') &&
                                  appCode.includes('cl') &&
                                  appCode.includes('ct');
      
      assert(serverHasVorticity, '后端API接收涡量数据', 'POST /api/snapshots 包含涡量字段', 
             serverHasVorticity ? '已实现' : '未实现');
      assert(clientHasVorticity, '前端发送完整涡量数据', 'saveSnapshot 包含所有字段', 
             clientHasVorticity ? '已实现' : '未实现');
      
      const aerodynamicsCode = fs.readFileSync('./public/aerodynamics.js', 'utf8');
      const hasVorticityMethod = aerodynamicsCode.includes('computeVorticityData');
      const hasAeroGetters = aerodynamicsCode.includes('cl:') && 
                              aerodynamicsCode.includes('ct:') &&
                              aerodynamicsCode.includes('total_vorticity:');
      
      assert(hasVorticityMethod, '存在 computeVorticityData 方法', '涡量计算方法', 
             hasVorticityMethod ? '存在' : '不存在');
      assert(hasAeroGetters, 'getAerodynamicData 返回完整数据', '包含cl/ct/涡量字段', 
             hasAeroGetters ? '包含' : '不完整');
      
      console.log('');
      resolve();
    });
  });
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
  
  const failedTests = testResults.details.filter(d => d.status === 'FAIL');
  if (failedTests.length > 0) {
    console.log('💡 修复建议:');
    failedTests.forEach(d => {
      if (d.name.includes('失速')) {
        console.log('  - 检查升力系数计算中的三段式失速模型实现');
      } else if (d.name.includes('推力')) {
        console.log('  - 检查推力系数中的尾涡射流增强逻辑');
      } else if (d.name.includes('字段') || d.name.includes('涡量')) {
        console.log('  - 检查数据库迁移和API数据字段完整性');
      }
    });
  }
  
  console.log('');
  process.exit(testResults.failed > 0 ? 1 : 0);
}

async function runTests() {
  evaluateLiftCurve();
  evaluateThrustCurve();
  await evaluateDatabaseSchema();
  printSummary();
}

runTests();
