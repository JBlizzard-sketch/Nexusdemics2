const Database = require('better-sqlite3');
const path = require('path');

// Initialize database
const dbPath = path.join(__dirname, '../data/academic_bot.db');
const db = new Database(dbPath);

// Enable WAL mode for better concurrency
db.pragma('journal_mode = WAL');

// Initialize database schema
function initializeDatabase() {
  // Users table
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      telegram_id TEXT UNIQUE NOT NULL,
      username TEXT,
      preferences TEXT DEFAULT '{}',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Projects table
  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      status TEXT DEFAULT 'active',
      timeline_data TEXT DEFAULT '{}',
      progress INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id)
    )
  `);

  // Documents table
  db.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      project_id INTEGER,
      filename TEXT NOT NULL,
      file_type TEXT,
      content_text TEXT,
      analysis_data TEXT DEFAULT '{}',
      upload_date DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id),
      FOREIGN KEY (project_id) REFERENCES projects (id)
    )
  `);

  // Research sessions table
  db.exec(`
    CREATE TABLE IF NOT EXISTS research_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      session_type TEXT NOT NULL,
      query TEXT,
      results TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id)
    )
  `);

  // User progress tracking
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      metric_type TEXT NOT NULL,
      metric_value TEXT,
      recorded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id)
    )
  `);

  console.log('✅ Database schema initialized');
}

// User management
function getOrCreateUser(telegramId, username = null) {
  try {
    let user = db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(telegramId);
    
    if (!user) {
      const insert = db.prepare('INSERT INTO users (telegram_id, username) VALUES (?, ?)');
      const result = insert.run(telegramId, username);
      user = { id: result.lastInsertRowid, telegram_id: telegramId, username };
      console.log(`📝 Created new user: ${telegramId}`);
    }
    
    return user;
  } catch (error) {
    console.error('Database error creating user:', error.message);
    return null;
  }
}

// Project management
function createProject(userId, title, description = '', timelineData = {}) {
  try {
    const insert = db.prepare(`
      INSERT INTO projects (user_id, title, description, timeline_data) 
      VALUES (?, ?, ?, ?)
    `);
    const result = insert.run(userId, title, description, JSON.stringify(timelineData));
    
    console.log(`📋 Created project "${title}" for user ${userId}`);
    return { id: result.lastInsertRowid, title, description, timeline_data: timelineData };
  } catch (error) {
    console.error('Database error creating project:', error.message);
    return null;
  }
}

function getUserProjects(userId) {
  try {
    const projects = db.prepare('SELECT * FROM projects WHERE user_id = ? ORDER BY updated_at DESC').all(userId);
    return projects.map(p => ({
      ...p,
      timeline_data: JSON.parse(p.timeline_data || '{}')
    }));
  } catch (error) {
    console.error('Database error fetching projects:', error.message);
    return [];
  }
}

function updateProjectProgress(projectId, progress, statusUpdate = null) {
  try {
    const updates = ['progress = ?', 'updated_at = CURRENT_TIMESTAMP'];
    const values = [progress];
    
    if (statusUpdate) {
      updates.push('status = ?');
      values.push(statusUpdate);
    }
    
    values.push(projectId);
    
    const update = db.prepare(`UPDATE projects SET ${updates.join(', ')} WHERE id = ?`);
    update.run(...values);
    
    console.log(`📊 Updated project ${projectId} progress to ${progress}%`);
    return true;
  } catch (error) {
    console.error('Database error updating project:', error.message);
    return false;
  }
}

// Document management
function saveDocument(userId, filename, fileType, contentText, projectId = null) {
  try {
    const insert = db.prepare(`
      INSERT INTO documents (user_id, project_id, filename, file_type, content_text) 
      VALUES (?, ?, ?, ?, ?)
    `);
    const result = insert.run(userId, projectId, filename, fileType, contentText);
    
    console.log(`📄 Saved document "${filename}" for user ${userId}`);
    return { id: result.lastInsertRowid, filename, file_type: fileType };
  } catch (error) {
    console.error('Database error saving document:', error.message);
    return null;
  }
}

function getUserDocuments(userId, limit = 10) {
  try {
    const documents = db.prepare(`
      SELECT id, filename, file_type, upload_date 
      FROM documents 
      WHERE user_id = ? 
      ORDER BY upload_date DESC 
      LIMIT ?
    `).all(userId, limit);
    
    return documents;
  } catch (error) {
    console.error('Database error fetching documents:', error.message);
    return [];
  }
}

// Research session tracking
function saveResearchSession(userId, sessionType, query, results) {
  try {
    const insert = db.prepare(`
      INSERT INTO research_sessions (user_id, session_type, query, results) 
      VALUES (?, ?, ?, ?)
    `);
    const result = insert.run(userId, sessionType, query, JSON.stringify(results));
    
    console.log(`🔍 Saved research session: ${sessionType} for user ${userId}`);
    return result.lastInsertRowid;
  } catch (error) {
    console.error('Database error saving research session:', error.message);
    return null;
  }
}

// Progress tracking
function recordProgress(userId, metricType, metricValue) {
  try {
    const insert = db.prepare(`
      INSERT INTO user_progress (user_id, metric_type, metric_value) 
      VALUES (?, ?, ?)
    `);
    insert.run(userId, metricType, JSON.stringify(metricValue));
    
    console.log(`📈 Recorded progress: ${metricType} for user ${userId}`);
    return true;
  } catch (error) {
    console.error('Database error recording progress:', error.message);
    return false;
  }
}

function getUserProgress(userId, metricType = null, limit = 50) {
  try {
    let query = 'SELECT * FROM user_progress WHERE user_id = ?';
    let params = [userId];
    
    if (metricType) {
      query += ' AND metric_type = ?';
      params.push(metricType);
    }
    
    query += ' ORDER BY recorded_at DESC LIMIT ?';
    params.push(limit);
    
    const progress = db.prepare(query).all(...params);
    return progress.map(p => ({
      ...p,
      metric_value: JSON.parse(p.metric_value || '{}')
    }));
  } catch (error) {
    console.error('Database error fetching progress:', error.message);
    return [];
  }
}

// Analytics and insights
function getUserAnalytics(userId) {
  try {
    const analytics = {};
    
    // Project statistics
    const projectStats = db.prepare(`
      SELECT 
        COUNT(*) as total_projects,
        AVG(progress) as avg_progress,
        COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed_projects
      FROM projects WHERE user_id = ?
    `).get(userId);
    
    // Document statistics
    const docStats = db.prepare(`
      SELECT 
        COUNT(*) as total_documents,
        COUNT(DISTINCT file_type) as file_types_used
      FROM documents WHERE user_id = ?
    `).get(userId);
    
    // Research session statistics
    const researchStats = db.prepare(`
      SELECT 
        COUNT(*) as total_sessions,
        COUNT(DISTINCT session_type) as session_types
      FROM research_sessions WHERE user_id = ?
    `).get(userId);
    
    return {
      projects: projectStats,
      documents: docStats,
      research: researchStats,
      generated_at: new Date().toISOString()
    };
  } catch (error) {
    console.error('Database error generating analytics:', error.message);
    return null;
  }
}

// Initialize database on module load
initializeDatabase();

module.exports = {
  getOrCreateUser,
  createProject,
  getUserProjects,
  updateProjectProgress,
  saveDocument,
  getUserDocuments,
  saveResearchSession,
  recordProgress,
  getUserProgress,
  getUserAnalytics,
  db // Export db instance for custom queries if needed
};