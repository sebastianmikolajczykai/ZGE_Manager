-- Notatki do zlecenia (uwaga klienta z 11.12.2026): dopisywane z karty zlecenia w dowolnej chwili, z datą i osobą.
-- Nowa tabela; istniejące dane zostają bez zmian (notatka wpisana przy dodawaniu zostaje w orders.note).
CREATE TABLE order_notes (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  written_at TEXT NOT NULL DEFAULT (datetime('now')),
  written_on TEXT NOT NULL,
  person TEXT NOT NULL,
  text TEXT NOT NULL CHECK (length(trim(text)) > 0)
);

CREATE INDEX idx_order_notes_order ON order_notes(order_id, id);
