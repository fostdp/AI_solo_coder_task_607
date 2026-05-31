const express = require('express');
const cors = require('cors');
const db = require('./database');
const path = require('path');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/parameters', (req, res) => {
  const { frequency, pitch_angle, amplitude, chord_length } = req.body;
  db.run(
    'INSERT INTO wing_parameters (frequency, pitch_angle, amplitude, chord_length) VALUES (?, ?, ?, ?)',
    [frequency, pitch_angle, amplitude, chord_length],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json({ id: this.lastID, frequency, pitch_angle, amplitude, chord_length });
    }
  );
});

app.get('/api/parameters', (req, res) => {
  db.all('SELECT * FROM wing_parameters ORDER BY created_at DESC LIMIT 20', (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

app.post('/api/snapshots', (req, res) => {
  const { 
    param_id, time, lift, thrust, drag, angle_of_attack, vortex_count,
    cl, cd, ct, total_vorticity, lev_vorticity, wake_vorticity,
    near_field_vorticity, max_vorticity, lev_count, wake_count,
    stall_te, stall_le, bound_circulation, wake_circulation
  } = req.body;
  db.run(
    `INSERT INTO aerodynamic_snapshots 
     (param_id, time, lift, thrust, drag, angle_of_attack, vortex_count,
      cl, cd, ct, total_vorticity, lev_vorticity, wake_vorticity,
      near_field_vorticity, max_vorticity, lev_count, wake_count,
      stall_te, stall_le, bound_circulation, wake_circulation) 
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [param_id, time, lift, thrust, drag, angle_of_attack, vortex_count,
     cl || 0, cd || 0, ct || 0, total_vorticity || 0, lev_vorticity || 0, 
     wake_vorticity || 0, near_field_vorticity || 0, max_vorticity || 0,
     lev_count || 0, wake_count || 0, stall_te || 0, stall_le || 0,
     bound_circulation || 0, wake_circulation || 0],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json({ id: this.lastID });
    }
  );
});

app.get('/api/snapshots/:paramId', (req, res) => {
  db.all(
    'SELECT * FROM aerodynamic_snapshots WHERE param_id = ? ORDER BY time',
    [req.params.paramId],
    (err, rows) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json(rows);
    }
  );
});

app.post('/api/coefficient-series', (req, res) => {
  const { param_id, series } = req.body;
  const stmt = db.prepare(`
    INSERT INTO coefficient_series 
    (param_id, time_index, time, cl, cd, ct, alpha, stall_te, stall_le)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  
  db.serialize(() => {
    series.forEach((point, index) => {
      stmt.run([
        param_id, index, point.time, point.cl, point.cd, point.ct, 
        point.alpha, point.stall_te || 0, point.stall_le || 0
      ]);
    });
    stmt.finalize((err) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json({ success: true, count: series.length });
    });
  });
});

app.get('/api/coefficient-series/:paramId', (req, res) => {
  db.all(
    `SELECT time_index, time, cl, cd, ct, alpha, stall_te, stall_le 
     FROM coefficient_series 
     WHERE param_id = ? 
     ORDER BY time_index`,
    [req.params.paramId],
    (err, rows) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json(rows);
    }
  );
});

app.delete('/api/coefficient-series/:paramId', (req, res) => {
  db.run(
    'DELETE FROM coefficient_series WHERE param_id = ?',
    [req.params.paramId],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json({ deleted: this.changes });
    }
  );
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`扑翼飞行器气动力模拟服务器运行在 http://localhost:${PORT}`);
});
