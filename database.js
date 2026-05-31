const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'flapping_wing.db');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS wing_parameters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    frequency REAL NOT NULL,
    pitch_angle REAL NOT NULL,
    amplitude REAL NOT NULL,
    chord_length REAL NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS aerodynamic_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    param_id INTEGER,
    time REAL NOT NULL,
    lift REAL NOT NULL,
    thrust REAL NOT NULL,
    drag REAL NOT NULL,
    angle_of_attack REAL NOT NULL,
    vortex_count INTEGER NOT NULL,
    cl REAL DEFAULT 0,
    cd REAL DEFAULT 0,
    ct REAL DEFAULT 0,
    total_vorticity REAL DEFAULT 0,
    lev_vorticity REAL DEFAULT 0,
    wake_vorticity REAL DEFAULT 0,
    near_field_vorticity REAL DEFAULT 0,
    max_vorticity REAL DEFAULT 0,
    lev_count INTEGER DEFAULT 0,
    wake_count INTEGER DEFAULT 0,
    stall_te REAL DEFAULT 0,
    stall_le REAL DEFAULT 0,
    bound_circulation REAL DEFAULT 0,
    wake_circulation REAL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (param_id) REFERENCES wing_parameters(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS coefficient_series (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    param_id INTEGER,
    time_index INTEGER NOT NULL,
    time REAL NOT NULL,
    cl REAL NOT NULL,
    cd REAL NOT NULL,
    ct REAL NOT NULL,
    alpha REAL NOT NULL,
    stall_te REAL DEFAULT 0,
    stall_le REAL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (param_id) REFERENCES wing_parameters(id)
  )`);

  db.all("PRAGMA table_info(aerodynamic_snapshots)", (err, rows) => {
    if (err) return;
    const columns = rows.map(r => r.name);
    const newColumns = ['cl', 'cd', 'ct', 'total_vorticity', 'lev_vorticity', 
                        'wake_vorticity', 'near_field_vorticity', 'max_vorticity',
                        'lev_count', 'wake_count', 'stall_te', 'stall_le',
                        'bound_circulation', 'wake_circulation'];
    
    newColumns.forEach(col => {
      if (!columns.includes(col)) {
        db.run(`ALTER TABLE aerodynamic_snapshots ADD COLUMN ${col} REAL DEFAULT 0`);
      }
    });
  });
});

module.exports = db;
