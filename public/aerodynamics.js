class Vortex {
  constructor(x, y, strength, age = 0) {
    this.x = x;
    this.y = y;
    this.strength = strength;
    this.age = age;
    this.maxAge = 500;
    this.vx = 0;
    this.vy = 0;
  }

  update(dt, freeStreamVelocity, inducedVelocity = { x: 0, y: 0 }) {
    this.vx = freeStreamVelocity * 50 + inducedVelocity.x;
    this.vy = inducedVelocity.y;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.age += 1;
    return this.age < this.maxAge;
  }

  get radius() {
    return Math.min(30, 5 + this.age * 0.05);
  }

  get opacity() {
    return Math.max(0, 1 - this.age / this.maxAge);
  }

  inducedVelocityAt(px, py) {
    const dx = px - this.x;
    const dy = py - this.y;
    const r2 = dx * dx + dy * dy;
    const r = Math.sqrt(r2);
    
    if (r < 5) return { x: 0, y: 0 };
    
    const factor = this.strength * this.opacity / (2 * Math.PI * r2);
    return {
      x: -dy * factor * 100,
      y: dx * factor * 100
    };
  }
}

class LeadingEdgeVortex extends Vortex {
  constructor(x, y, strength) {
    super(x, y, strength, 0);
    this.maxAge = 200;
    this.attached = true;
    this.shedTime = 0;
    this.formationTime = 0;
  }

  update(dt, freeStreamVelocity, inducedVelocity = { x: 0, y: 0 }) {
    this.formationTime += dt;
    
    if (this.attached && this.formationTime > 0.15) {
      this.attached = false;
    }
    
    if (this.attached) {
      this.age += 1;
      return this.age < this.maxAge;
    }
    
    return super.update(dt, freeStreamVelocity, inducedVelocity);
  }
}

class WakeVortex extends Vortex {
  constructor(x, y, strength, sign) {
    super(x, y, strength, 0);
    this.sign = sign;
    this.maxAge = 400;
    this.coreRadius = 3;
    this.vortexSheetId = null;
  }

  update(dt, freeStreamVelocity, inducedVelocity = { x: 0, y: 0 }) {
    this.coreRadius = Math.min(15, 3 + this.age * 0.03);
    return super.update(dt, freeStreamVelocity, inducedVelocity);
  }
}

class LeishmanBeddoesStall {
  constructor(options = {}) {
    this.alphaStatic = options.alphaStatic || 18 * Math.PI / 180;
    this.tauV = options.tauV || 0.08;
    this.tauD = options.tauD || 0.3;
    this.k = options.k || 0.75;
    
    this.alphaEq = 0;
    this.alphaPrime = 0;
    this.fAlpha = 0;
    this.fAlphaPrime = 0;
    this.trailingEdgeSeparation = 0;
    this.leadingEdgeSeparation = 0;
    
    this.clHistory = [];
    this.maxHistory = 50;
  }

  update(alpha, pitchRate, dt, flappingFrequency = 0) {
    const alphaMag = Math.abs(alpha);
    const alphaSign = Math.sign(alpha) || 1;
    
    const reducedFreq = flappingFrequency > 0 ? 
      (flappingFrequency * 0.2) / Math.max(1, 8) : 0;
    
    const dynamicStallAngle = this.alphaStatic * (1 + 0.3 * reducedFreq);
    const pitchEffect = Math.min(0.1, Math.abs(pitchRate) * 0.002);
    
    this.alphaEq = alphaMag * (1 + pitchEffect);
    
    const timeScale = Math.max(dt, 0.001);
    const lagFactorV = Math.exp(-timeScale / this.tauV);
    const lagFactorD = Math.exp(-timeScale / this.tauD);
    
    this.fAlpha = lagFactorV * this.fAlpha + (1 - lagFactorV) * this.alphaEq;
    this.fAlphaPrime = lagFactorD * this.fAlphaPrime + (1 - lagFactorD) * this.alphaEq;
    
    if (this.fAlpha < dynamicStallAngle) {
      this.trailingEdgeSeparation = 0;
    } else if (this.fAlpha < dynamicStallAngle * 1.2) {
      const progress = (this.fAlpha - dynamicStallAngle) / (dynamicStallAngle * 0.2);
      this.trailingEdgeSeparation = progress * progress * 0.5;
    } else {
      this.trailingEdgeSeparation = 0.5 + Math.min(0.5, (this.fAlpha - dynamicStallAngle * 1.2) * 2);
    }
    
    if (this.fAlphaPrime > dynamicStallAngle * 1.15) {
      const levProgress = (this.fAlphaPrime - dynamicStallAngle * 1.15) / (dynamicStallAngle * 0.3);
      this.leadingEdgeSeparation = Math.min(1, levProgress * levProgress);
    } else {
      this.leadingEdgeSeparation *= Math.max(0, 1 - timeScale * 3);
    }
    
    const clMax = 2 * Math.PI * Math.sin(dynamicStallAngle);
    let cl;
    
    if (this.alphaEq < dynamicStallAngle) {
      cl = 2 * Math.PI * Math.sin(this.alphaEq);
    } else {
      const attachedFlow = clMax * (1 - this.trailingEdgeSeparation * 0.6);
      const separatedFlow = clMax * 0.4 * (1 - this.leadingEdgeSeparation);
      cl = attachedFlow * (1 - this.leadingEdgeSeparation * 0.5) + separatedFlow * this.leadingEdgeSeparation;
    }
    
    return {
      cl: cl * alphaSign,
      cdBase: this.trailingEdgeSeparation * 0.15 + this.leadingEdgeSeparation * 0.1,
      stallState: {
        trailingEdge: this.trailingEdgeSeparation,
        leadingEdge: this.leadingEdgeSeparation,
        dynamicAngle: dynamicStallAngle * 180 / Math.PI,
        equivalentAOA: this.alphaEq * 180 / Math.PI
      }
    };
  }

  reset() {
    this.alphaEq = 0;
    this.alphaPrime = 0;
    this.fAlpha = 0;
    this.fAlphaPrime = 0;
    this.trailingEdgeSeparation = 0;
    this.leadingEdgeSeparation = 0;
    this.clHistory = [];
  }
}

class VortexSheet {
  constructor() {
    this.vortices = [];
    this.rollupThreshold = 0.5;
  }

  addVortex(vortex) {
    this.vortices.push(vortex);
  }

  computeRollup(dt) {
    const rollups = [];
    
    for (let i = 0; i < this.vortices.length; i++) {
      for (let j = i + 1; j < this.vortices.length; j++) {
        const v1 = this.vortices[i];
        const v2 = this.vortices[j];
        
        const dx = v2.x - v1.x;
        const dy = v2.y - v1.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < 20 && v1.sign !== v2.sign && v1.age > 20 && v2.age > 20) {
          rollups.push({ v1, v2, dist });
        }
      }
    }
    
    return rollups;
  }

  applyVortexInteraction(dt) {
    for (let i = 0; i < this.vortices.length; i++) {
      let totalInducedX = 0;
      let totalInducedY = 0;
      
      for (let j = 0; j < this.vortices.length; j++) {
        if (i !== j) {
          const induced = this.vortices[j].inducedVelocityAt(
            this.vortices[i].x,
            this.vortices[i].y
          );
          totalInducedX += induced.x * 0.3;
          totalInducedY += induced.y * 0.3;
        }
      }
      
      this.vortices[i].vx += totalInducedX;
      this.vortices[i].vy += totalInducedY;
    }
  }
}

class UnifiedUVLMSolver {
  constructor(options = {}) {
    this.rho = 1.225;
    this.chord = options.chord || 0.2;
    this.span = options.span || 0.5;
    this.numPanels = options.numPanels || 10;
    this.panelLength = this.chord / this.numPanels;
    
    this.stallModel = new LeishmanBeddoesStall(options);
    this.vortexSheet = new VortexSheet();
    
    this.boundCirculation = 0;
    this.wakeCirculation = 0;
    this.inducedDownwash = 0;
    
    this.panels = this.initializePanels();
  }

  initializePanels() {
    const panels = [];
    for (let i = 0; i < this.numPanels; i++) {
      panels.push({
        x: i * this.panelLength,
        chord: this.panelLength,
        gamma: 0,
        controlPoint: {
          x: (i + 0.75) * this.panelLength,
          y: 0
        },
        collocationPoint: {
          x: (i + 0.25) * this.panelLength,
          y: 0
        }
      });
    }
    return panels;
  }

  computeInducedVelocityAtPoint(px, py, vortices) {
    let vx = 0;
    let vy = 0;
    
    vortices.forEach(v => {
      const induced = v.inducedVelocityAt(px, py);
      vx += induced.x;
      vy += induced.y;
    });
    
    return { vx, vy };
  }

  computeDownwash(alphaRad, freeStreamVelocity, vortices) {
    let totalDownwash = 0;
    
    this.panels.forEach(panel => {
      const induced = this.computeInducedVelocityAtPoint(
        panel.collocationPoint.x * 100,
        0,
        vortices
      );
      totalDownwash += induced.vy;
    });
    
    this.inducedDownwash = totalDownwash / this.numPanels;
    return this.inducedDownwash;
  }

  computeCirculationDistribution(alphaRad, effectiveVelocity, vortices) {
    const cl = 2 * Math.PI * Math.sin(alphaRad);
    const circulationPerUnitSpan = 0.5 * cl * effectiveVelocity * this.chord;
    
    this.panels.forEach((panel, i) => {
      const chordwiseFraction = i / this.numPanels;
      const ellipticFactor = Math.sqrt(Math.max(0, 1 - Math.pow(2 * chordwiseFraction - 1, 2)));
      panel.gamma = circulationPerUnitSpan * ellipticFactor * 0.1;
    });
    
    this.boundCirculation = circulationPerUnitSpan;
    return circulationPerUnitSpan;
  }

  computeAerodynamics(inputs) {
    const {
      angleOfAttack,
      flappingVelocity,
      verticalVelocity,
      freeStreamVelocity,
      vortices,
      pitchRate = 0,
      flappingFrequency = 0,
      dt = 0.016
    } = inputs;

    const alphaRad = angleOfAttack * Math.PI / 180;
    
    const wakeInduced = this.computeInducedVelocityAtPoint(
      this.chord * 50,
      0,
      vortices.filter(v => v instanceof WakeVortex)
    );
    
    const totalVelX = freeStreamVelocity + flappingVelocity + wakeInduced.vx * 0.05;
    const totalVelY = verticalVelocity + wakeInduced.vy * 0.05;
    
    const effectiveVelocity = Math.sqrt(totalVelX * totalVelX + totalVelY * totalVelY);
    const effectiveAlpha = alphaRad + Math.atan2(totalVelY, Math.max(totalVelX, 0.1));
    
    const stallResult = this.stallModel.update(
      effectiveAlpha,
      pitchRate,
      dt,
      flappingFrequency
    );
    
    this.computeCirculationDistribution(effectiveAlpha, effectiveVelocity, vortices);
    this.computeDownwash(effectiveAlpha, freeStreamVelocity, vortices);
    
    let cl = stallResult.cl;
    
    let levAugmentation = 0;
    const levVortices = vortices.filter(v => v instanceof LeadingEdgeVortex && v.attached);
    levVortices.forEach(v => {
      levAugmentation += Math.abs(v.strength) * v.opacity * 0.08;
    });
    
    if (stallResult.stallState.leadingEdge > 0.3) {
      cl += levAugmentation * (1 - stallResult.stallState.leadingEdge);
    }
    
    cl = Math.max(-1.8, Math.min(2.2, cl));
    
    const cd0 = 0.05;
    const inducedDrag = (cl * cl) / (Math.PI * 8);
    const stallDrag = stallResult.cdBase;
    const cd = cd0 + inducedDrag + stallDrag;
    
    const ct = this.computeThrustCoefficient(
      effectiveAlpha,
      flappingVelocity,
      freeStreamVelocity,
      vortices,
      stallResult.stallState
    );
    
    const dynamicPressure = 0.5 * this.rho * effectiveVelocity * effectiveVelocity;
    const area = this.chord * this.span;
    
    this.wakeCirculation = vortices
      .filter(v => v instanceof WakeVortex)
      .reduce((sum, v) => sum + v.strength * v.opacity, 0);
    
    return {
      lift: cl * dynamicPressure * area,
      drag: cd * dynamicPressure * area,
      thrust: ct * dynamicPressure * area,
      liftCoefficient: cl,
      dragCoefficient: cd,
      thrustCoefficient: ct,
      effectiveAngleOfAttack: effectiveAlpha * 180 / Math.PI,
      boundCirculation: this.boundCirculation,
      wakeCirculation: this.wakeCirculation,
      stallState: stallResult.stallState,
      inducedDownwash: this.inducedDownwash
    };
  }

  computeThrustCoefficient(alpha, flappingVelocity, freeStreamVelocity, vortices, stallState) {
    const flappingFreqTerm = Math.abs(flappingVelocity) / Math.max(freeStreamVelocity, 0.1);
    
    let wakeJetEffect = 0;
    const nearWake = vortices.filter(v => v instanceof WakeVortex && v.age < 150);
    
    nearWake.forEach(v => {
      wakeJetEffect += Math.abs(v.strength) * v.opacity;
    });
    wakeJetEffect *= 0.5;
    
    const advanceRatio = freeStreamVelocity / Math.max(Math.abs(flappingVelocity), 0.1);
    const propulsiveEfficiency = Math.max(0, 0.85 - 0.15 * advanceRatio);
    
    let ct = flappingFreqTerm * propulsiveEfficiency * 0.5;
    
    if (flappingFreqTerm > 0.25) {
      const jetBoost = Math.min(1.0, (flappingFreqTerm - 0.25) * 3);
      ct += wakeJetEffect * jetBoost * 0.8;
    }
    
    ct *= (1 - stallState.leadingEdge * 0.3 - stallState.trailingEdge * 0.2);
    
    return Math.max(0, ct);
  }

  computeVortexStrength(lift, velocity) {
    return lift / (this.rho * velocity * this.span) * 0.1;
  }

  updateVortexSheet(vortices, dt, freeStreamVelocity) {
    this.vortexSheet.vortices = vortices.filter(v => v instanceof WakeVortex);
    this.vortexSheet.applyVortexInteraction(dt);
  }

  reset() {
    this.stallModel.reset();
    this.boundCirculation = 0;
    this.wakeCirculation = 0;
    this.inducedDownwash = 0;
  }
}

class FlappingWingSimulation {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.solver = new UnifiedUVLMSolver();
    
    this.params = {
      frequency: 3,
      pitchAngle: 5,
      amplitude: 30,
      freeStreamVelocity: 8,
      chord: 0.2
    };

    this.time = 0;
    this.vortices = [];
    this.leadingEdgeVortices = [];
    this.wakeVortices = [];
    this.lastShedTime = 0;
    this.shedInterval = 0.05;

    this.aeroData = {
      lift: 0,
      drag: 0,
      thrust: 0,
      angleOfAttack: 0,
      effectiveAOA: 0,
      cl: 0,
      cd: 0,
      ct: 0,
      stallState: { trailingEdge: 0, leadingEdge: 0 },
      vorticity: {}
    };

    this.scale = 200;
    this.offsetX = 200;
    this.offsetY = 300;
    this.isRunning = true;
    this.paramId = null;
  }

  setFrequency(freq) {
    this.params.frequency = freq;
  }

  setPitchAngle(angle) {
    this.params.pitchAngle = angle;
  }

  setAmplitude(amp) {
    this.params.amplitude = amp;
  }

  setFreeStreamVelocity(vel) {
    this.params.freeStreamVelocity = vel;
  }

  getFlappingAngle() {
    return this.params.amplitude * Math.sin(2 * Math.PI * this.params.frequency * this.time);
  }

  getFlappingVelocity() {
    return this.params.amplitude * Math.PI / 180 * 2 * Math.PI * this.params.frequency * 
           Math.cos(2 * Math.PI * this.params.frequency * this.time) * 0.1;
  }

  getVerticalVelocity() {
    return this.params.amplitude * Math.PI / 180 * this.params.frequency * 2 * Math.PI * 
           Math.cos(2 * Math.PI * this.params.frequency * this.time) * 0.5;
  }

  getPitchRate() {
    return -this.params.pitchAngle * 2 * Math.PI * this.params.frequency *
           Math.sin(2 * Math.PI * this.params.frequency * this.time) * 0.5;
  }

  getInstantaneousAOA() {
    const flappingAngle = this.getFlappingAngle();
    const verticalVel = this.getVerticalVelocity();
    const effectiveAOA = this.params.pitchAngle + flappingAngle * 0.3 +
                        Math.atan2(verticalVel, this.params.freeStreamVelocity) * 180 / Math.PI;
    return effectiveAOA;
  }

  generateLeadingEdgeVortex(stallState) {
    const aoa = this.getInstantaneousAOA();
    
    if (stallState.leadingEdge > 0.2 || Math.abs(aoa) > 12) {
      const strengthFactor = Math.max(stallState.leadingEdge, Math.abs(aoa) / 35);
      const strength = (aoa > 0 ? 1 : -1) * strengthFactor * 2.5;
      const wingPos = this.getWingPosition();
      const lex = wingPos.leadingEdge.x;
      const ley = wingPos.leadingEdge.y;
      
      const recentLEVs = this.leadingEdgeVortices.filter(v => v.age < 30);
      if (recentLEVs.length < 2) {
        const lev = new LeadingEdgeVortex(
          lex + Math.cos(aoa * Math.PI / 180) * 20,
          ley + Math.sin(aoa * Math.PI / 180) * 20 - (aoa > 0 ? 15 : -15),
          strength
        );
        this.leadingEdgeVortices.push(lev);
      }
    }
  }

  shedWakeVortex() {
    const wingPos = this.getWingPosition();
    const tex = wingPos.trailingEdge.x;
    const tey = wingPos.trailingEdge.y;
    
    const lift = this.aeroData.lift;
    const circulation = this.solver.computeVortexStrength(
      Math.abs(lift), 
      this.params.freeStreamVelocity
    );
    const sign = lift > 0 ? 1 : -1;
    
    const vortex = new WakeVortex(
      tex,
      tey,
      circulation * sign,
      sign
    );
    this.wakeVortices.push(vortex);
  }

  updateVortices(dt) {
    const allVortices = [...this.leadingEdgeVortices, ...this.wakeVortices];
    
    this.wakeVortices.forEach(v1 => {
      let inducedX = 0;
      let inducedY = 0;
      
      this.wakeVortices.forEach(v2 => {
        if (v1 !== v2) {
          const induced = v2.inducedVelocityAt(v1.x, v1.y);
          inducedX += induced.x * 0.2;
          inducedY += induced.y * 0.2;
        }
      });
      
      v1.vx = this.params.freeStreamVelocity * 50 + inducedX;
      v1.vy = inducedY;
    });
    
    this.leadingEdgeVortices = this.leadingEdgeVortices.filter(v => {
      return v.update(dt, this.params.freeStreamVelocity);
    });

    this.wakeVortices = this.wakeVortices.filter(v => {
      const alive = v.update(dt, this.params.freeStreamVelocity, { x: v.vx, y: v.vy });
      
      if (v.age > 40 && v.age < 50 && Math.random() > 0.6) {
        const pairVortex = new WakeVortex(
          v.x + 5,
          v.y + v.sign * 12,
          v.strength * 0.4,
          -v.sign
        );
        this.wakeVortices.push(pairVortex);
      }
      
      return alive;
    });

    this.vortices = [...this.leadingEdgeVortices, ...this.wakeVortices];
  }

  getWingPosition() {
    const flappingAngle = this.getFlappingAngle();
    const totalAngle = this.params.pitchAngle + flappingAngle * 0.2;
    const angleRad = totalAngle * Math.PI / 180;
    
    const wingY = Math.sin(flappingAngle * Math.PI / 180) * 80;
    
    const chordPixels = this.params.chord * this.scale;
    
    return {
      leadingEdge: {
        x: this.offsetX,
        y: this.offsetY + wingY
      },
      trailingEdge: {
        x: this.offsetX + chordPixels * Math.cos(angleRad),
        y: this.offsetY + wingY - chordPixels * Math.sin(angleRad)
      },
      angle: totalAngle,
      verticalOffset: wingY
    };
  }

  update(dt) {
    if (!this.isRunning) return;

    const prevAOA = this.aeroData.angleOfAttack;
    this.time += dt;
    
    const flappingVel = this.getFlappingVelocity();
    const verticalVel = this.getVerticalVelocity();
    const aoa = this.getInstantaneousAOA();
    const pitchRate = (aoa - prevAOA) / dt;

    this.aeroData.angleOfAttack = aoa;

    const allVortices = [...this.leadingEdgeVortices, ...this.wakeVortices];
    const aero = this.solver.computeAerodynamics({
      angleOfAttack: aoa,
      flappingVelocity: flappingVel,
      verticalVelocity: verticalVel,
      freeStreamVelocity: this.params.freeStreamVelocity,
      vortices: allVortices,
      pitchRate: pitchRate,
      flappingFrequency: this.params.frequency,
      dt: dt
    });

    this.aeroData.lift = aero.lift;
    this.aeroData.drag = aero.drag;
    this.aeroData.thrust = aero.thrust;
    this.aeroData.effectiveAOA = aero.effectiveAngleOfAttack;
    this.aeroData.cl = aero.liftCoefficient;
    this.aeroData.cd = aero.dragCoefficient;
    this.aeroData.ct = aero.thrustCoefficient;
    this.aeroData.stallState = aero.stallState;

    this.computeVorticityData();

    if (this.time - this.lastShedTime > this.shedInterval) {
      this.generateLeadingEdgeVortex(aero.stallState);
      this.shedWakeVortex();
      this.lastShedTime = this.time;
    }

    this.updateVortices(dt);
  }

  computeVorticityData() {
    let totalVorticity = 0;
    let levVorticity = 0;
    let wakeVorticity = 0;
    let maxVorticity = 0;

    this.leadingEdgeVortices.forEach(v => {
      const vort = v.strength * v.opacity;
      levVorticity += vort;
      totalVorticity += vort;
      maxVorticity = Math.max(maxVorticity, Math.abs(vort));
    });

    this.wakeVortices.forEach(v => {
      const vort = v.strength * v.opacity;
      wakeVorticity += vort;
      totalVorticity += vort;
      maxVorticity = Math.max(maxVorticity, Math.abs(vort));
    });

    const nearFieldVorticity = this.wakeVortices
      .filter(v => v.age < 100)
      .reduce((sum, v) => sum + v.strength * v.opacity, 0);

    this.aeroData.vorticity = {
      total: totalVorticity,
      leadingEdge: levVorticity,
      wake: wakeVorticity,
      nearField: nearFieldVorticity,
      maximum: maxVorticity,
      levCount: this.leadingEdgeVortices.length,
      wakeCount: this.wakeVortices.length,
      boundCirculation: this.solver.boundCirculation,
      wakeCirculation: this.solver.wakeCirculation
    };
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    this.drawBackground();
    this.drawVorticityField();
    this.drawStreamlines();
    this.drawVorticityContours();
    this.drawVelocityVectors();
    this.drawWakeVortices();
    this.drawLeadingEdgeVortices();
    this.drawWing();
    this.drawForceVectors();
    this.drawStallIndicator();
  }

  drawBackground() {
    const ctx = this.ctx;
    ctx.strokeStyle = 'rgba(0, 212, 255, 0.1)';
    ctx.lineWidth = 1;
    
    for (let i = 0; i < this.canvas.width; i += 50) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, this.canvas.height);
      ctx.stroke();
    }
    
    for (let i = 0; i < this.canvas.height; i += 50) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(this.canvas.width, i);
      ctx.stroke();
    }
  }

  drawVelocityVectors() {
    const ctx = this.ctx;
    const spacing = 80;
    const arrowLength = 20;
    
    ctx.strokeStyle = 'rgba(107, 203, 119, 0.4)';
    ctx.fillStyle = 'rgba(107, 203, 119, 0.4)';
    ctx.lineWidth = 1;

    for (let y = 50; y < this.canvas.height - 50; y += spacing) {
      for (let x = 50; x < this.canvas.width - 50; x += spacing) {
        let inducedX = this.params.freeStreamVelocity * 3;
        let inducedY = 0;

        this.wakeVortices.forEach(v => {
          const dx = x - v.x;
          const dy = y - v.y;
          const r2 = dx * dx + dy * dy;
          if (r2 > 100) {
            const factor = v.strength * v.opacity / (2 * Math.PI * r2);
            inducedX += -dy * factor * 100;
            inducedY += dx * factor * 100;
          }
        });

        const mag = Math.sqrt(inducedX * inducedX + inducedY * inducedY);
        if (mag > 0) {
          const nx = inducedX / mag * arrowLength;
          const ny = inducedY / mag * arrowLength;

          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + nx, y + ny);
          ctx.stroke();

          const angle = Math.atan2(ny, nx);
          ctx.beginPath();
          ctx.moveTo(x + nx, y + ny);
          ctx.lineTo(
            x + nx - 5 * Math.cos(angle - Math.PI / 6),
            y + ny - 5 * Math.sin(angle - Math.PI / 6)
          );
          ctx.lineTo(
            x + nx - 5 * Math.cos(angle + Math.PI / 6),
            y + ny - 5 * Math.sin(angle + Math.PI / 6)
          );
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }

  drawWakeVortices() {
    const ctx = this.ctx;

    this.wakeVortices.forEach(v => {
      const gradient = ctx.createRadialGradient(v.x, v.y, 0, v.x, v.y, v.radius);
      const color = v.sign > 0 ? '255, 217, 61' : '255, 107, 107';
      gradient.addColorStop(0, `rgba(${color}, ${v.opacity * 0.8})`);
      gradient.addColorStop(0.5, `rgba(${color}, ${v.opacity * 0.3})`);
      gradient.addColorStop(1, `rgba(${color}, 0)`);

      ctx.beginPath();
      ctx.arc(v.x, v.y, v.radius, 0, Math.PI * 2);
      ctx.fillStyle = gradient;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(v.x, v.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = v.sign > 0 ? '#ffd93d' : '#ff6b6b';
      ctx.fill();
    });
  }

  drawLeadingEdgeVortices() {
    const ctx = this.ctx;

    this.leadingEdgeVortices.forEach(v => {
      const gradient = ctx.createRadialGradient(v.x, v.y, 0, v.x, v.y, v.radius * 1.5);
      const intensity = v.attached ? 1 : 0.7;
      gradient.addColorStop(0, `rgba(255, 107, 107, ${v.opacity * 0.9 * intensity})`);
      gradient.addColorStop(0.4, `rgba(255, 150, 100, ${v.opacity * 0.5 * intensity})`);
      gradient.addColorStop(1, 'rgba(255, 107, 107, 0)');

      ctx.beginPath();
      ctx.arc(v.x, v.y, v.radius * 1.5, 0, Math.PI * 2);
      ctx.fillStyle = gradient;
      ctx.fill();

      ctx.strokeStyle = `rgba(255, 107, 107, ${v.opacity * 0.6})`;
      ctx.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        const startAngle = Math.random() * Math.PI * 2;
        ctx.arc(v.x, v.y, v.radius * (0.5 + i * 0.25), startAngle, startAngle + Math.PI * 1.5);
        ctx.stroke();
      }
      
      if (v.attached) {
        ctx.beginPath();
        ctx.arc(v.x, v.y, v.radius + 5, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    });
  }

  drawWing() {
    const ctx = this.ctx;
    const wingPos = this.getWingPosition();
    
    const le = wingPos.leadingEdge;
    const te = wingPos.trailingEdge;

    const wingGradient = ctx.createLinearGradient(le.x, le.y, te.x, te.y);
    wingGradient.addColorStop(0, '#00d4ff');
    wingGradient.addColorStop(0.5, '#0099cc');
    wingGradient.addColorStop(1, '#006699');

    ctx.beginPath();
    ctx.moveTo(le.x, le.y - 3);
    ctx.lineTo(te.x, te.y - 1);
    ctx.lineTo(te.x, te.y + 1);
    ctx.lineTo(le.x, le.y + 3);
    ctx.closePath();
    ctx.fillStyle = wingGradient;
    ctx.fill();

    ctx.strokeStyle = 'rgba(0, 212, 255, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(le.x, le.y);
    ctx.lineTo(te.x, te.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(le.x, le.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#00ffff';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(te.x, te.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#00d4ff';
    ctx.fill();
  }

  drawForceVectors() {
    const ctx = this.ctx;
    const wingPos = this.getWingPosition();
    const centerX = (wingPos.leadingEdge.x + wingPos.trailingEdge.x) / 2;
    const centerY = (wingPos.leadingEdge.y + wingPos.trailingEdge.y) / 2;

    const liftScale = 10;
    const thrustScale = 15;

    const liftVector = this.aeroData.lift * liftScale;
    const thrustVector = this.aeroData.thrust * thrustScale;

    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(centerX, centerY - liftVector);
    ctx.strokeStyle = '#7b2cbf';
    ctx.lineWidth = 3;
    ctx.stroke();

    const liftAngle = -Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(centerX, centerY - liftVector);
    ctx.lineTo(
      centerX - 8 * Math.cos(liftAngle - Math.PI / 6),
      centerY - liftVector - 8 * Math.sin(liftAngle - Math.PI / 6)
    );
    ctx.lineTo(
      centerX - 8 * Math.cos(liftAngle + Math.PI / 6),
      centerY - liftVector - 8 * Math.sin(liftAngle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fillStyle = '#7b2cbf';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(centerX - thrustVector, centerY);
    ctx.strokeStyle = '#00ff88';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(centerX - thrustVector, centerY);
    ctx.lineTo(centerX - thrustVector + 8, centerY - 5);
    ctx.lineTo(centerX - thrustVector + 8, centerY + 5);
    ctx.closePath();
    ctx.fillStyle = '#00ff88';
    ctx.fill();

    ctx.font = '12px Arial';
    ctx.fillStyle = '#7b2cbf';
    ctx.fillText('L', centerX + 10, centerY - liftVector / 2);
    ctx.fillStyle = '#00ff88';
    ctx.fillText('T', centerX - thrustVector / 2, centerY - 10);
  }

  drawStreamlines() {
    const ctx = this.ctx;
    const numStreamlines = 12;
    const startY = 80;
    const endY = this.canvas.height - 80;
    const stepSize = 5;
    const maxSteps = 150;

    for (let i = 0; i < numStreamlines; i++) {
      let x = 50;
      let y = startY + (endY - startY) * (i / (numStreamlines - 1));
      const startColor = i / numStreamlines;

      ctx.beginPath();
      ctx.moveTo(x, y);

      let totalLen = 0;
      for (let step = 0; step < maxSteps; step++) {
        let velX = this.params.freeStreamVelocity * 2;
        let velY = 0;

        this.wakeVortices.forEach(v => {
          const dx = x - v.x;
          const dy = y - v.y;
          const r2 = dx * dx + dy * dy;
          if (r2 > 25) {
            const factor = v.strength * v.opacity / (2 * Math.PI * r2);
            velX += -dy * factor * 60;
            velY += dx * factor * 60;
          }
        });

        this.leadingEdgeVortices.forEach(v => {
          const dx = x - v.x;
          const dy = y - v.y;
          const r2 = dx * dx + dy * dy;
          if (r2 > 25) {
            const factor = v.strength * v.opacity / (2 * Math.PI * r2);
            velX += -dy * factor * 80;
            velY += dx * factor * 80;
          }
        });

        const mag = Math.sqrt(velX * velX + velY * velY);
        if (mag > 0.01) {
          x += velX / mag * stepSize;
          y += velY / mag * stepSize;
          totalLen += stepSize;
        }

        ctx.lineTo(x, y);

        if (x > this.canvas.width + 50 || x < -50 || y < -50 || y > this.canvas.height + 50) break;
      }

      const hue = 190 + startColor * 30;
      const lightness = 40 + Math.min(20, totalLen / 30);
      ctx.strokeStyle = `hsla(${hue}, 80%, ${lightness}%, ${0.25 + startColor * 0.2})`;
      ctx.lineWidth = 1 + startColor * 0.5;
      ctx.stroke();
    }
  }

  drawVorticityField() {
    const ctx = this.ctx;
    const gridSize = 15;
    const maxVorticity = 1.5;

    const allVortices = [...this.leadingEdgeVortices, ...this.wakeVortices];

    for (let y = gridSize; y < this.canvas.height - gridSize; y += gridSize) {
      for (let x = gridSize; x < this.canvas.width - gridSize; x += gridSize) {
        let vorticity = 0;

        allVortices.forEach(v => {
          const dx = x - v.x;
          const dy = y - v.y;
          const r2 = dx * dx + dy * dy;
          const r = Math.sqrt(r2);
          
          if (r < v.radius * 4) {
            const decay = Math.exp(-r2 / (2 * v.radius * v.radius));
            vorticity += v.strength * v.opacity * decay * 0.5;
          }
        });

        const normalizedVort = Math.max(-maxVorticity, Math.min(maxVorticity, vorticity)) / maxVorticity;
        
        let r, g, b, a;
        if (normalizedVort > 0) {
          r = 255;
          g = Math.floor(200 * (1 - normalizedVort));
          b = Math.floor(100 * (1 - normalizedVort));
          a = Math.abs(normalizedVort) * 0.35;
        } else if (normalizedVort < 0) {
          r = Math.floor(100 * (1 + normalizedVort));
          g = Math.floor(200 * (1 + normalizedVort));
          b = 255;
          a = Math.abs(normalizedVort) * 0.35;
        } else {
          continue;
        }

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a})`;
        ctx.fillRect(x - gridSize / 2, y - gridSize / 2, gridSize, gridSize);
      }
    }
  }

  drawVorticityContours() {
    const ctx = this.ctx;
    const allVortices = [...this.leadingEdgeVortices, ...this.wakeVortices];
    
    allVortices.forEach(v => {
      if (v.opacity < 0.2) return;
      
      const baseRadius = v.radius * 2;
      const isPositive = v.strength > 0;
      
      for (let contour = 0; contour < 3; contour++) {
        const radius = baseRadius * (0.5 + contour * 0.5);
        const alpha = v.opacity * (0.3 - contour * 0.08);
        
        if (alpha <= 0) continue;
        
        ctx.beginPath();
        ctx.arc(v.x, v.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = isPositive 
          ? `rgba(255, ${180 - contour * 50}, ${80 - contour * 20}, ${alpha})`
          : `rgba(${80 - contour * 20}, ${180 - contour * 50}, 255, ${alpha})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    });
  }

  drawStallIndicator() {
    const ctx = this.ctx;
    const stallState = this.aeroData.stallState;
    
    if (!stallState) return;
    
    const x = 750;
    const y = 50;
    const width = 120;
    const height = 60;
    
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(x, y, width, height);
    ctx.strokeStyle = 'rgba(0, 212, 255, 0.5)';
    ctx.strokeRect(x, y, width, height);
    
    ctx.font = '11px Arial';
    ctx.fillStyle = '#fff';
    ctx.fillText('失速状态', x + 10, y + 18);
    
    ctx.fillStyle = '#ff6b6b';
    ctx.fillText(`TE: ${(stallState.trailingEdge * 100).toFixed(0)}%`, x + 10, y + 35);
    
    ctx.fillStyle = stallState.leadingEdge > 0.3 ? '#ff3333' : '#ffcc00';
    ctx.fillText(`LE: ${(stallState.leadingEdge * 100).toFixed(0)}%`, x + 70, y + 35);
    
    const barWidth = width - 20;
    ctx.fillStyle = '#333';
    ctx.fillRect(x + 10, y + 42, barWidth, 8);
    
    const teWidth = barWidth * stallState.trailingEdge;
    const leWidth = barWidth * stallState.leadingEdge;
    
    ctx.fillStyle = '#ff6b6b';
    ctx.fillRect(x + 10, y + 42, teWidth, 8);
    ctx.fillStyle = '#ff3333';
    ctx.fillRect(x + 10 + teWidth, y + 42, leWidth, 8);
  }

  getAerodynamicData() {
    const vort = this.aeroData.vorticity || {};
    return {
      lift: this.aeroData.lift,
      thrust: this.aeroData.thrust,
      drag: this.aeroData.drag,
      angleOfAttack: this.aeroData.angleOfAttack,
      effectiveAOA: this.aeroData.effectiveAOA,
      cl: this.aeroData.cl || 0,
      cd: this.aeroData.cd || 0,
      ct: this.aeroData.ct || 0,
      vortexCount: this.vortices.length,
      total_vorticity: vort.total || 0,
      lev_vorticity: vort.leadingEdge || 0,
      wake_vorticity: vort.wake || 0,
      near_field_vorticity: vort.nearField || 0,
      max_vorticity: vort.maximum || 0,
      lev_count: vort.levCount || 0,
      wake_count: vort.wakeCount || 0,
      stall_te: this.aeroData.stallState?.trailingEdge || 0,
      stall_le: this.aeroData.stallState?.leadingEdge || 0,
      bound_circulation: vort.boundCirculation || 0,
      wake_circulation: vort.wakeCirculation || 0
    };
  }

  getParameters() {
    return {
      frequency: this.params.frequency,
      pitchAngle: this.params.pitchAngle,
      amplitude: this.params.amplitude,
      chordLength: this.params.chord
    };
  }
}
