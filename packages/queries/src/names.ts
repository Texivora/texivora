// SQLite's keywords, and words the parser reserves besides, which a name
// must be quoted to use.
const keywords = new Set(
  `abort action add after all alter always analyze and as asc attach
  autoincrement before begin between by cascade case cast check collate column
  commit conflict constraint create cross current current_date current_time
  current_timestamp database default deferrable deferred delete desc detach
  distinct do drop each else end escape except exclude exclusive exists explain
  fail filter first following for foreign from full generated glob group groups
  having if ignore immediate in index indexed initially inner insert instead
  intersect into is isnull join key last left like limit match materialized
  natural no not nothing notnull null nulls of offset on or order others outer
  over partition plan pragma preceding primary query raise range recursive
  references regexp reindex release rename replace restrict returning right
  rollback row rows savepoint select set table temp temporary then ties to
  transaction trigger unbounded union unique update using vacuum values view
  virtual when where window with without true false
  count current_user low_priority read session_user show sql_calc_found_rows
  system_user write`.split(/\s+/),
);
const plainName = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** A name as SQL writes it: as it is when it can be, quoted otherwise. */
export function quoteName(name: string) {
  if (plainName.test(name) && !keywords.has(name.toLowerCase())) {
    return name;
  }

  // The parser cannot read a doubled quote in a name, so a name with a
  // double quote in it is quoted with backticks, as SQLite also reads.
  if (name.includes('"') && !name.includes('`')) {
    return `\`${name}\``;
  }

  return `"${name.replaceAll('"', '""')}"`;
}

/** A text value as SQL writes it, in single quotes. */
export function quoteText(text: string) {
  return `'${text.replaceAll("'", "''")}'`;
}
