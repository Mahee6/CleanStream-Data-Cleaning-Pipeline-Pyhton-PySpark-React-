import client from './client.js';

export const getLoadConfig = (flowId) =>
  client.get(`/flows/${flowId}/load`).then((r) => r.data);

export const saveLoadConfig = (flowId, data) =>
  client.post(`/flows/${flowId}/load`, data).then((r) => r.data);

export const updateLoadConfig = (flowId, data) =>
  client.patch(`/flows/${flowId}/load`, data).then((r) => r.data);

export const executePipeline = (flowId) =>
  client.post(`/flows/${flowId}/execute`).then((r) => r.data);

export const getRuns = (flowId) =>
  client.get(`/flows/${flowId}/runs`).then((r) => r.data);

export const getRun = (flowId, runId) =>
  client.get(`/flows/${flowId}/runs/${runId}`).then((r) => r.data);
