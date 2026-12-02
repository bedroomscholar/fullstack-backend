import pool from "../config/db.js";

// The API calls the field "year", the table calls it "release_year".
const MOVIE_COLUMNS = "id, title, release_year AS year, genre";

// Allow-lists: API field name on the left, table column name on the right.
const SORT_COLUMNS = {
  id: "id",
  year: "release_year",
  title: "title",
};

const UPDATABLE_COLUMNS = {
  title: "title",
  genre: "genre",
  year: "release_year",
};

// The Controller uses this list to check the "sort" query parameter.
export const SORT_FIELDS = Object.keys(SORT_COLUMNS);

export async function findAll({ genre, minYear, sort } = {}) {
  const conditions = [];
  const values = [];

  if (genre !== undefined) {
    values.push(genre);
    conditions.push(`LOWER(genre) = LOWER($${values.length})`);
  }
  if (minYear !== undefined) {
    values.push(minYear);
    conditions.push(`release_year >= $${values.length}`);
  }

  const where =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const orderBy = Object.hasOwn(SORT_COLUMNS, sort ?? "id")
    ? SORT_COLUMNS[sort ?? "id"]
    : "id";

  const result = await pool.query(
    `SELECT ${MOVIE_COLUMNS}
     FROM movies
     ${where}
     ORDER BY ${orderBy}, id`,
    values
  );
  return result.rows;
}

export async function findById(id) {
  const result = await pool.query(
    `SELECT ${MOVIE_COLUMNS}
     FROM movies
     WHERE id = $1`,
    [id]
  );
  return result.rows[0] ?? null;
}

export async function create(movie) {
  const result = await pool.query(
    `INSERT INTO movies (title, genre, release_year)
     VALUES ($1, $2, $3)
     RETURNING ${MOVIE_COLUMNS}`,
    [movie.title, movie.genre, movie.year]
  );
  return result.rows[0];
}

export async function replace(id, movie) {
  const result = await pool.query(
    `UPDATE movies
     SET title = $1, genre = $2, release_year = $3
     WHERE id = $4
     RETURNING ${MOVIE_COLUMNS}`,
    [movie.title, movie.genre, movie.year, id]
  );
  return result.rows[0] ?? null;
}

export async function update(id, updates) {
  const setClauses = [];
  const values = [];

  for (const [field, column] of Object.entries(UPDATABLE_COLUMNS)) {
    if (updates[field] !== undefined) {
      values.push(updates[field]);
      setClauses.push(`${column} = $${values.length}`);
    }
  }

  // Nothing to change: return the movie as it is.
  if (setClauses.length === 0) return findById(id);

  values.push(id);

  const result = await pool.query(
    `UPDATE movies
     SET ${setClauses.join(", ")}
     WHERE id = $${values.length}
     RETURNING ${MOVIE_COLUMNS}`,
    values
  );
  return result.rows[0] ?? null;
}

// Returns true when a row was deleted, false when the id did not exist.
export async function remove(id) {
  const result = await pool.query(
    `DELETE FROM movies
     WHERE id = $1`,
    [id]
  );
  return result.rowCount > 0;
}