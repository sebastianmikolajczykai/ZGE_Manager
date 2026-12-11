-- Uwagi klienta z 11.12.2026 (część 2):
-- 1) Dane klienta (klient, telefon, miejscowość, działka) można dopisać później z karty zlecenia:
--    nowe zdarzenie „client_set” w historii. SQLite nie zmienia CHECK, więc przebudowa tabeli historii
--    (dane przepisane 1:1, razem ze stanem do cofania). Nic nie jest usuwane.
CREATE TABLE order_history_new (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  happened_at TEXT NOT NULL DEFAULT (datetime('now')),
  happened_on TEXT NOT NULL,
  person TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('created', 'step_done', 'checked', 'undone', 'payment_call', 'limit_changed', 'lead_changed', 'step_assigned', 'measurement_set', 'number_set', 'client_set')),
  step_position INTEGER,
  step_name TEXT,
  note TEXT,
  undo_data TEXT,
  reverted INTEGER NOT NULL DEFAULT 0 CHECK (reverted IN (0, 1))
);
INSERT INTO order_history_new (id, order_id, happened_at, happened_on, person, action, step_position, step_name, note, undo_data, reverted)
  SELECT id, order_id, happened_at, happened_on, person, action, step_position, step_name, note, undo_data, reverted FROM order_history;
DROP TABLE order_history;
ALTER TABLE order_history_new RENAME TO order_history;
CREATE INDEX idx_history_order ON order_history(order_id, id);

-- 2) Notatki można poprawić i usunąć. Kto i kiedy poprawił / usunął zostaje zapisane;
--    usunięta notatka znika z karty, ale zostaje w bazie (da się ją odzyskać ręcznie).
ALTER TABLE order_notes ADD COLUMN edited_on TEXT;
ALTER TABLE order_notes ADD COLUMN edited_by TEXT;
ALTER TABLE order_notes ADD COLUMN deleted_on TEXT;
ALTER TABLE order_notes ADD COLUMN deleted_by TEXT;
