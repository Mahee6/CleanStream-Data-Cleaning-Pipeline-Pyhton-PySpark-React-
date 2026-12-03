import client from './client.js';

export const listConnections = (params) =>
  client.get('/connections', { params }).then((r) => r.data);

export const getConnection = (id) =>
  client.get(`/connections/${id}`).then((r) => r.data);

export const createConnection = (data) =>
  client.post('/connections', data).then((r) => r.data);

export const updateConnection = (id, data) =>
  client.patch(`/connections/${id}`, data).then((r) => r.data);

export const deleteConnection = (id) =>
  client.delete(`/connections/${id}`).then((r) => r.data);

export const testSavedConnection = (id) =>
  client.post(`/connections/${id}/test`).then((r) => r.data);
