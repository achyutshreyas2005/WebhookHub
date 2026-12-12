
import api from "./api";

export const getEndpoints = async () => {
  const response = await api.get("/api/endpoints");
  return response.data;
};

export const createEndpoint = async (name) => {
  const response = await api.post("/api/endpoints", { name });
  return response.data;
};

export const deleteEndpoint = async (id) => {
  const response = await api.delete(`/api/endpoints/${id}`);
  return response.data;
};
