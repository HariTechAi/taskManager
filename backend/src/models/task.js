const VALID_CATEGORIES = ['daily', 'weekly', 'monthly'];
const VALID_DAYS_OF_WEEK = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Convert SQLite row integers (0/1) to proper booleans for API consumers.
 * @param {object|undefined} row
 * @returns {object|null}
 */
function serializeTask(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    reminder_enabled: Boolean(row.reminder_enabled),
    reminder_time: row.reminder_time || null,
    day_of_week: row.day_of_week || null,
    day_of_month: row.day_of_month ?? null,
    is_paused: Boolean(row.is_paused),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/**
 * Validate and normalize incoming task payload for create/update.
 * @param {object} payload
 * @param {object} [existing]
 * @returns {{ error?: string, data?: object }}
 */
function validateTaskInput(payload, existing = null) {
  const title = payload.title !== undefined ? String(payload.title).trim() : existing?.title;
  if (!title) {
    return { error: 'Task title is required.' };
  }

  const category = payload.category !== undefined ? payload.category : existing?.category;
  if (!VALID_CATEGORIES.includes(category)) {
    return { error: `Category must be one of: ${VALID_CATEGORIES.join(', ')}.` };
  }

  const reminderEnabled =
    payload.reminder_enabled !== undefined
      ? Boolean(payload.reminder_enabled)
      : Boolean(existing?.reminder_enabled ?? false);

  let reminderTime =
    payload.reminder_time !== undefined ? payload.reminder_time : existing?.reminder_time ?? null;
  if (reminderTime === '') reminderTime = null;
  if (reminderTime !== null && !TIME_REGEX.test(reminderTime)) {
    return { error: 'reminder_time must be in 24-hour HH:MM format (e.g. 06:00 or 21:30).' };
  }
  if (reminderEnabled && !reminderTime) {
    return { error: 'reminder_time is required when reminder is enabled.' };
  }

  let dayOfWeek = null;
  let dayOfMonth = null;

  if (category === 'weekly') {
    const rawDay = payload.day_of_week !== undefined ? payload.day_of_week : existing?.day_of_week ?? null;
    if (rawDay !== null && rawDay !== '') {
      if (!VALID_DAYS_OF_WEEK.includes(rawDay)) {
        return { error: `day_of_week must be one of: ${VALID_DAYS_OF_WEEK.join(', ')}.` };
      }
      dayOfWeek = rawDay;
    } else if (reminderEnabled) {
      return { error: 'day_of_week is required for weekly tasks with a reminder.' };
    }
  } else if (category === 'monthly') {
    const rawMonthDay =
      payload.day_of_month !== undefined ? payload.day_of_month : existing?.day_of_month ?? null;
    if (rawMonthDay !== null && rawMonthDay !== '') {
      const parsed = Number(rawMonthDay);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 31) {
        return { error: 'day_of_month must be an integer between 1 and 31.' };
      }
      dayOfMonth = parsed;
    } else if (reminderEnabled) {
      return { error: 'day_of_month is required for monthly tasks with a reminder.' };
    }
  }

  const isPaused =
    payload.is_paused !== undefined
      ? Boolean(payload.is_paused)
      : Boolean(existing?.is_paused ?? false);

  return {
    data: {
      title,
      category,
      reminder_enabled: reminderEnabled ? 1 : 0,
      reminder_time: reminderTime,
      day_of_week: dayOfWeek,
      day_of_month: dayOfMonth,
      is_paused: isPaused ? 1 : 0,
    },
  };
}

/**
 * Create a TaskModel bound to a SQLite database instance.
 * @param {import('better-sqlite3').Database} db
 */
function createTaskModel(db) {
  const ORDER_BY = "ORDER BY is_paused ASC, COALESCE(reminder_time, '99:99') ASC, id ASC";

  const listAllStmt = db.prepare(`SELECT * FROM tasks ${ORDER_BY}`);
  const listByCategoryStmt = db.prepare(`SELECT * FROM tasks WHERE category = ? ${ORDER_BY}`);
  const getByIdStmt = db.prepare('SELECT * FROM tasks WHERE id = ?');
  const insertStmt = db.prepare(`
    INSERT INTO tasks (title, category, reminder_enabled, reminder_time, day_of_week, day_of_month, is_paused)
    VALUES (@title, @category, @reminder_enabled, @reminder_time, @day_of_week, @day_of_month, @is_paused)
  `);
  const updateStmt = db.prepare(`
    UPDATE tasks
    SET title = @title,
        category = @category,
        reminder_enabled = @reminder_enabled,
        reminder_time = @reminder_time,
        day_of_week = @day_of_week,
        day_of_month = @day_of_month,
        is_paused = @is_paused,
        updated_at = datetime('now')
    WHERE id = @id
  `);
  const setPausedStmt = db.prepare(`
    UPDATE tasks
    SET is_paused = ?,
        updated_at = datetime('now')
    WHERE id = ?
  `);
  const deleteStmt = db.prepare('DELETE FROM tasks WHERE id = ?');

  return {
    listAll() {
      return listAllStmt.all().map(serializeTask);
    },

    listByCategory(category) {
      return listByCategoryStmt.all(category).map(serializeTask);
    },

    getById(id) {
      return serializeTask(getByIdStmt.get(id));
    },

    create(data) {
      const info = insertStmt.run(data);
      return this.getById(info.lastInsertRowid);
    },

    update(id, data) {
      updateStmt.run({ id, ...data });
      return this.getById(id);
    },

    setPaused(id, isPaused) {
      setPausedStmt.run(isPaused ? 1 : 0, id);
      return this.getById(id);
    },

    remove(id) {
      const info = deleteStmt.run(id);
      return info.changes > 0;
    },
  };
}

module.exports = {
  VALID_CATEGORIES,
  VALID_DAYS_OF_WEEK,
  validateTaskInput,
  createTaskModel,
};
