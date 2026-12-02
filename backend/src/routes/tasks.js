const express = require('express');
const { VALID_CATEGORIES, validateTaskInput } = require('../models/task');

/**
 * Parse and validate positive integer route parameter :id.
 * @param {string} rawId
 * @returns {number|null}
 */
function parseTaskId(rawId) {
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * Create Express router for /tasks endpoints.
 * @param {ReturnType<import('../models/task').createTaskModel>} taskModel
 * @param {() => void} [onTasksChanged]
 */
function createTasksRouter(taskModel, onTasksChanged = () => {}) {
  const router = express.Router();

  router.get('/', (_req, res) => {
    res.json(taskModel.listAll());
  });

  router.get('/:category', (req, res) => {
    const { category } = req.params;
    if (!VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({
        error: `Invalid category "${category}". Must be one of: ${VALID_CATEGORIES.join(', ')}.`,
      });
    }
    return res.json(taskModel.listByCategory(category));
  });

  router.post('/', (req, res) => {
    const { error, data } = validateTaskInput(req.body || {});
    if (error) {
      return res.status(400).json({ error });
    }
    const created = taskModel.create(data);
    onTasksChanged();
    return res.status(201).json(created);
  });

  router.put('/:id', (req, res) => {
    const id = parseTaskId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid task id.' });
    }
    const existing = taskModel.getById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Task not found.' });
    }
    const { error, data } = validateTaskInput(req.body || {}, existing);
    if (error) {
      return res.status(400).json({ error });
    }
    const updated = taskModel.update(id, data);
    onTasksChanged();
    return res.json(updated);
  });

  router.patch('/:id/pause', (req, res) => {
    const id = parseTaskId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid task id.' });
    }
    const existing = taskModel.getById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Task not found.' });
    }
    const nextPaused =
      req.body && req.body.is_paused !== undefined
        ? Boolean(req.body.is_paused)
        : !existing.is_paused;
    const updated = taskModel.setPaused(id, nextPaused);
    onTasksChanged();
    return res.json(updated);
  });

  router.delete('/:id', (req, res) => {
    const id = parseTaskId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid task id.' });
    }
    const deleted = taskModel.remove(id);
    if (!deleted) {
      return res.status(404).json({ error: 'Task not found.' });
    }
    onTasksChanged();
    return res.json({ deleted: true, id });
  });

  return router;
}

module.exports = { createTasksRouter };
