-- „Plan na dziś” (uwaga klienta z 11.12.2026): lista rzeczy do zrobienia z przypomnieniem co 15 minut.
-- Niezrobione pozycje przechodzą na kolejne dni, aż ktoś je odhaczy albo usunie. Nowa tabela, nic nie jest zmieniane.
CREATE TABLE plan_items (
  id INTEGER PRIMARY KEY,
  text TEXT NOT NULL CHECK (length(trim(text)) > 0),
  for_person TEXT,
  added_on TEXT NOT NULL,
  done_on TEXT
);

CREATE INDEX idx_plan_items_done ON plan_items(done_on);
