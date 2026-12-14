-- Peso do desafio (ex.: wall ball 9/6 kg, kettlebell 24/16 kg). Opcional.
alter table challenges add column if not exists load_m numeric;
alter table challenges add column if not exists load_f numeric;
