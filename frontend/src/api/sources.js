import client from './client.js';

export const getSource = (flowId) =>
  client.get(`/flows/${flowId}/source`).then((r) => r.data);

export const saveSource = (flowId, data) =>
  client.post(`/flows/${flowId}/source`, data).then((r) => r.data);

export const updateSource = (flowId, data) =>
  client.patch(`/flows/${flowId}/source`, data).then((r) => r.data);

export const testConnection = (data) =>
  client.post('/sources/test-connection', data).then((r) => r.data);

export const listTables = (params) =>
  client.get('/sources/tables', { params }).then((r) => r.data);

export const listBlobs = (params) =>
  client.get('/sources/blobs', { params }).then((r) => r.data);
