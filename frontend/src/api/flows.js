import client from './client.js';

export const getFlows = () =>
  client.get('/flows').then((r) => r.data);

export const createFlow = (data) =>
  client.post('/flows', data).then((r) => r.data);

export const getFlow = (id) =>
  client.get(`/flows/${id}`).then((r) => r.data);

export const updateFlow = (id, data) =>
  client.patch(`/flows/${id}`, data).then((r) => r.data);

export const deleteFlow = (id) =>
  client.delete(`/flows/${id}`).then((r) => r.data);

export const getFlowStatus = (id) =>
  client.get(`/flows/${id}/status`).then((r) => r.data);
