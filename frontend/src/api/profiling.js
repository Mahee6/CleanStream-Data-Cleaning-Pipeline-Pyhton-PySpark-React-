import client from './client.js';

export const triggerProfiling = (flowId) =>
  client.post(`/flows/${flowId}/profile`).then((r) => r.data);

export const getProfiles = (flowId) =>
  client.get(`/flows/${flowId}/profile`).then((r) => r.data);

export const updateColumnProfile = (flowId, columnName, data) =>
  client.patch(`/flows/${flowId}/profile/${encodeURIComponent(columnName)}`, data).then((r) => r.data);

export const getDataPreview = (flowId, page = 1, pageSize = 20) =>
  client.get(`/flows/${flowId}/preview`, { params: { page, page_size: pageSize } }).then((r) => r.data);
