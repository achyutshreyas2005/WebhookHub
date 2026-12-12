export const getCaptureRows = (response) =>
  Array.isArray(response?.data) ? response.data : [];

export const mergeCaptureRows = (currentRows, incomingRows) => {
  const rowsById = new Map();

  for (const capture of [...incomingRows, ...currentRows]) {
    const id = capture._id || capture.id;

    if (id) {
      rowsById.set(id, capture);
    }
  }

  return [...rowsById.values()].sort(
    (left, right) =>
      new Date(right.receivedAt || 0) - new Date(left.receivedAt || 0)
  );
};

export const addCaptureIfMissing = (currentRows, capture) =>
  mergeCaptureRows(currentRows, [capture]);
