
import api from "./api";

export const getCaptures = async (endpointId, page = 1) => {
  const response = await api.get(
    `/api/endpoints/${endpointId}/captures`,
    {
      params: { page, limit: 20 },
    }
  );

  return response.data;
};

export const getCaptureDetails = async (endpointId, captureId) => {
  const response = await api.get(
    `/api/endpoints/${endpointId}/captures/${captureId}`
  );

  return response.data;
};
