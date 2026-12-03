import client from './client.js';

export const getRules = (flowId) =>
  client.get(`/flows/${flowId}/rules`).then((r) => r.data);

export const addRule = (flowId, data) =>
  client.post(`/flows/${flowId}/rules`, data).then((r) => r.data);

export const updateRule = (flowId, ruleId, data) =>
  client.patch(`/flows/${flowId}/rules/${ruleId}`, data).then((r) => r.data);

export const deleteRule = (flowId, ruleId) =>
  client.delete(`/flows/${flowId}/rules/${ruleId}`).then((r) => r.data);

export const reorderRules = (flowId, order) =>
  client.post(`/flows/${flowId}/rules/reorder`, { order }).then((r) => r.data);

export const previewRuleImpact = (flowId, ruleId) =>
  client.get(`/flows/${flowId}/rules/${ruleId}/preview`).then((r) => r.data);

export const getCleanedPreview = (flowId, limit = 500) =>
  client.get(`/flows/${flowId}/rules/preview-all`, { params: { limit } }).then((r) => r.data);
