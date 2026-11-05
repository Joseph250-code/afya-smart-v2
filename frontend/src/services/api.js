
const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000"
).replace(/\/+$/, "");

export async function apiRequest(endpoint, options = {}) {
  const {
    method = "GET",
    body,
    token,
    headers = {},
    responseType = "json",
    ...requestOptions
  } = options;

  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const isBlob = typeof Blob !== "undefined" && body instanceof Blob;
  const isSearchParams = body instanceof URLSearchParams;

  const requestHeaders = {
    Accept: responseType === "blob" ? "application/pdf, application/octet-stream, */*" : "application/json",
    ...headers
  };

  if (body !== undefined && !isFormData && !isBlob && !isSearchParams) {
    requestHeaders["Content-Type"] = "application/json";
  }

  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  const requestBody = body === undefined
    ? undefined
    : isFormData || isBlob || isSearchParams
      ? body
      : JSON.stringify(body);

  let response;

  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...requestOptions,
      method,
      headers: requestHeaders,
      body: requestBody
    });
  } catch {
    throw new Error(
      "Unable to connect to Afya Smart. Check your internet connection or try again later."
    );
  }

  if (response.status === 204) {
    return null;
  }

  if (responseType === "blob" && response.ok) {
    return response.blob();
  }

  const contentType = response.headers.get("content-type") || "";

  let data;

  try {
    if (contentType.includes("application/json")) {
      data = await response.json();
    } else {
      data = await response.text();
    }
  } catch {
    throw new Error("The server returned an unreadable response.");
  }

  if (!response.ok) {
    const message = typeof data === "object" && data !== null
      ? data.message || data.error || data.detail || "The request could not be completed."
      : data || "The request could not be completed.";

    throw new Error(
      typeof message === "string"
        ? message
        : "The request could not be completed."
    );
  }

  return data;
}
