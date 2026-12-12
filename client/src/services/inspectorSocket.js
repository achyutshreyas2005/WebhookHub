const getTransport = (socket) =>
  socket.io?.engine?.transport?.name || "unknown";

const isAuthenticationError = (message = "") =>
  /authentication required|invalid authentication token|invalid or expired token/i
    .test(message);

export const startInspectorSocket = (
  createSocket,
  token,
  endpointId,
  callbacks
) => {
  const socket = createSocket(token);
  const cleanup = attachInspectorSocketListeners(
    socket,
    endpointId,
    callbacks
  );

  return (reason) => cleanup(reason);
};

export const attachInspectorSocketListeners = (
  socket,
  endpointId,
  {
    reloadHistory,
    onStatus,
    onCapture,
    onAuthenticationError
  }
) => {
  let hasConnected = false;

  const onConnect = () => {
    console.info("Socket connected", {
      socketId: socket.id,
      transport: getTransport(socket)
    });
    onStatus("Connected");
    socket.emit("subscribe:endpoint", endpointId);

    if (hasConnected) {
      reloadHistory();
    }

    hasConnected = true;
  };

  const onDisconnect = (reason) => {
    console.warn("Socket disconnected", {
      socketId: socket.id,
      reason,
      transport: getTransport(socket)
    });
    onStatus(`Disconnected: ${reason}`);
  };

  const onConnectError = (error) => {
    console.error("Socket connection error", {
      socketId: socket.id,
      message: error.message,
      transport: getTransport(socket)
    });
    onStatus(
      isAuthenticationError(error.message)
        ? "Session expired. Please sign in again."
        : "Connection error"
    );

    if (isAuthenticationError(error.message)) {
      socket.disconnect();
      onAuthenticationError();
    }
  };

  const onSubscriptionSuccess = () => onStatus("Connected");
  const onSubscriptionError = (error) =>
    onStatus(error.message || "Subscription failed");
  const onWebhookReceived = (capture) => onCapture(capture);
  const onAuthenticationExpired = () => {
    onStatus("Session expired. Please sign in again.");
    onAuthenticationError();
  };

  socket.on("connect", onConnect);
  socket.on("disconnect", onDisconnect);
  socket.on("connect_error", onConnectError);
  socket.on("subscription:success", onSubscriptionSuccess);
  socket.on("subscription:error", onSubscriptionError);
  socket.on("webhook:received", onWebhookReceived);
  socket.on("auth:expired", onAuthenticationExpired);

  return (reason = "effect cleanup") => {
    console.info("Socket effect cleanup", {
      socketId: socket.id,
      endpointId,
      reason,
      transport: getTransport(socket)
    });

    socket.off("connect", onConnect);
    socket.off("disconnect", onDisconnect);
    socket.off("connect_error", onConnectError);
    socket.off("subscription:success", onSubscriptionSuccess);
    socket.off("subscription:error", onSubscriptionError);
    socket.off("webhook:received", onWebhookReceived);
    socket.off("auth:expired", onAuthenticationExpired);
    socket.disconnect();
  };
};
