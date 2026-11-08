
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../services/api";
import { useAuth } from "../../context/AuthContext";

/*
 * Handles different response formats returned by the backend.
 */
function getRows(response) {
  if (Array.isArray(response)) return response;

  const possibleRows = [
    "medical_records",
    "appointments",
    "patients",
    "doctors",
    "prescriptions",
    "prescription_items",
    "requests",
    "registrations",
    "results",
    "items",
    "data"
  ];

  for (const key of possibleRows) {
    if (Array.isArray(response?.[key])) {
      return response[key];
    }
  }

  return [];
}

function formatDate(value) {
  if (!value) return "Not specified";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString();
}

function getLocalDate() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function Field({ label, children }) {
  return (
    <label className="module-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function ModuleState({ loading, error, empty, onRetry }) {
  if (loading) {
    return <div className="module-state">Loading records...</div>;
  }

  if (error) {
    return (
      <div className="module-state module-error">
        <p>{error}</p>
        <button
          type="button"
          className="secondary-button"
          onClick={onRetry}
        >
          Try again
        </button>
      </div>
    );
  }

  if (empty) {
    return <div className="module-state">No records found.</div>;
  }

  return null;
}

function DataTable({ columns, rows, emptyMessage }) {
  if (!rows.length) {
    return <div className="module-state">{emptyMessage}</div>;
  }

  return (
    <div className="module-table-wrapper">
