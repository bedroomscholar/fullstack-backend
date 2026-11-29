require("dotenv").config();

const express = require("express");
const morgan = require("morgan");
const pool = require("./db");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json());
app.use(morgan("dev"));

// The API calls the field "year", the table calls it "release_year".
const MOVIE_COLUMNS = "id, title, release_year AS year, genre";

// Largest value a PostgreSQL INTEGER column can hold.
const MAX_INT = 2147483647;

function validateMovie(body, partial = false) {
  const errors = [];
  const maximumYear = new Date().getFullYear() + 5;

  if (!partial && body.title === undefined) {
    errors.push("title is required");
  }
  if (
    body.title !== undefined &&
    (typeof body.title !== "string" || body.title.trim().length === 0)
  ) {
    errors.push("title must be a non-empty string");
  }

  if (!partial && body.year === undefined) {
    errors.push("year is required");
  }
  if (
    body.year !== undefined &&
    (!Number.isInteger(body.year) ||
      body.year < 1888 ||
      body.year > maximumYear)
  ) {
    errors.push(`year must be an integer between 1888 and ${maximumYear}`);
  }

  if (!partial && body.genre === undefined) {
    errors.push("genre is required");
  }
  if (
    body.genre !== undefined &&
    (typeof body.genre !== "string" || body.genre.trim().length === 0)
  ) {
    errors.push("genre must be a non-empty string");
  }

  return errors;
}

function sendValidationError(res, details) {
  return res.status(400).json({
    error: {
      code: "VALIDATION_ERROR",
      message: "Movie data is invalid",
      details,
    },
  });
}

function sendMovieNotFound(res) {
  return res.status(404).json({
    error: {
      code: "MOVIE_NOT_FOUND",
      message: "Movie not found",
    },
  });
}

function sendInvalidId(res) {
  return res.status(400).json({
    error: {
      code: "INVALID_ID",
      message: "Movie id must be a positive integer",
    },
  });
}

// Returns the id as a number, or null when the URL part is not a valid id.
function parseId(value) {
  if (!/^\d+$/.test(value)) return null;
  const id = Number(value);
  if (id < 1 || id > MAX_INT) return null;
  return id;
}

// GET /health/database: proves that Express can run SQL
app.get("/health/database", async (req, res, next) => {
  try {
    const result = await pool.query("SELECT NOW() AS database_time");
    res.json({
      status: "ok",
      databaseTime: result.rows[0].database_time,
    });
  } catch (error) {
    next(error);
  }
});

// GET /movies: return all, with optional filters and sorting
app.get("/movies", async (req, res, next) => {
  const { genre, minYear, sort } = req.query;
  const errors = [];

  if (genre !== undefined && typeof genre !== "string") {
    errors.push("genre must be a single value");
  }

  let minYearNumber;
  if (minYear !== undefined) {
    minYearNumber = Number(minYear);
    if (
      typeof minYear !== "string" ||
      minYear.trim() === "" ||
      !Number.isInteger(minYearNumber) ||
      Math.abs(minYearNumber) > MAX_INT
    ) {
      errors.push("minYear must be an integer");
    }
  }

  // Allow-list: the client picks a key, the server decides the column name.
  const sortColumns = {
    id: "id",
    year: "release_year",
    title: "title",
  };
  if (
    sort !== undefined &&
    (typeof sort !== "string" || !Object.hasOwn(sortColumns, sort))
  ) {
    errors.push("sort must be one of: id, year, title");
  }

  if (errors.length > 0) {
    return res.status(400).json({
      error: {
        code: "INVALID_QUERY",
        message: "Query parameters are invalid",
        details: errors,
      },
    });
  }

  const conditions = [];
  const values = [];

  if (genre !== undefined) {
    values.push(genre);
    conditions.push(`LOWER(genre) = LOWER($${values.length})`);
  }
  if (minYear !== undefined) {
    values.push(minYearNumber);
    conditions.push(`release_year >= $${values.length}`);
  }

  const where =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const orderBy = sortColumns[sort ?? "id"];

  try {
    const result = await pool.query(
      `SELECT ${MOVIE_COLUMNS}
       FROM movies
       ${where}
       ORDER BY ${orderBy}, id`,
      values
    );
    res.status(200).json(result.rows);
  } catch (error) {
    next(error);
  }
});

// GET /movies/:id: return one
app.get("/movies/:id", async (req, res, next) => {
  const id = parseId(req.params.id);
  if (id === null) return sendInvalidId(res);

  try {
    const result = await pool.query(
      `SELECT ${MOVIE_COLUMNS}
       FROM movies
       WHERE id = $1`,
      [id]
    );
    if (result.rows.length === 0) return sendMovieNotFound(res);
    res.status(200).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

// POST /movies: create
app.post("/movies", async (req, res, next) => {
  const body = req.body ?? {};
  const errors = validateMovie(body, false);
  if (errors.length > 0) return sendValidationError(res, errors);

  try {
    const result = await pool.query(
      `INSERT INTO movies (title, genre, release_year)
       VALUES ($1, $2, $3)
       RETURNING ${MOVIE_COLUMNS}`,
      [body.title, body.genre, body.year]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

// PUT /movies/:id: full replacement
app.put("/movies/:id", async (req, res, next) => {
  const id = parseId(req.params.id);
  if (id === null) return sendInvalidId(res);

  const body = req.body ?? {};
  const errors = validateMovie(body, false);
  if (errors.length > 0) return sendValidationError(res, errors);

  try {
    const result = await pool.query(
      `UPDATE movies
       SET title = $1, genre = $2, release_year = $3
       WHERE id = $4
       RETURNING ${MOVIE_COLUMNS}`,
      [body.title, body.genre, body.year, id]
    );
    if (result.rows.length === 0) return sendMovieNotFound(res);
    res.status(200).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

// PATCH /movies/:id: partial update
app.patch("/movies/:id", async (req, res, next) => {
  const id = parseId(req.params.id);
  if (id === null) return sendInvalidId(res);

  const body = req.body ?? {};
  const errors = validateMovie(body, true);
  if (errors.length > 0) return sendValidationError(res, errors);

  // Allow-list: API field name on the left, table column name on the right.
  const allowedFields = {
    title: "title",
    genre: "genre",
    year: "release_year",
  };

  const setClauses = [];
  const values = [];

  for (const [field, column] of Object.entries(allowedFields)) {
    if (body[field] !== undefined) {
      values.push(body[field]);
      setClauses.push(`${column} = $${values.length}`);
    }
  }

  if (setClauses.length === 0) {
    return sendValidationError(res, [
      "body must contain at least one of: title, genre, year",
    ]);
  }

  values.push(id);

  try {
    const result = await pool.query(
      `UPDATE movies
       SET ${setClauses.join(", ")}
       WHERE id = $${values.length}
       RETURNING ${MOVIE_COLUMNS}`,
      values
    );
    if (result.rows.length === 0) return sendMovieNotFound(res);
    res.status(200).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

// DELETE /movies/:id
app.delete("/movies/:id", async (req, res, next) => {
  const id = parseId(req.params.id);
  if (id === null) return sendInvalidId(res);

  try {
    const result = await pool.query(
      `DELETE FROM movies
       WHERE id = $1
       RETURNING id`,
      [id]
    );
    if (result.rows.length === 0) return sendMovieNotFound(res);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// Unknown route
app.use((req, res) => {
  res.status(404).json({
    error: {
      code: "ROUTE_NOT_FOUND",
      message: "The requested route does not exist",
    },
  });
});

// Central error middleware: must have 4 parameters and come last
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      error: {
        code: "INVALID_JSON",
        message: "Request body is not valid JSON",
      },
    });
  }

  console.error(err);
  res.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message: "Something went wrong on the server",
    },
  });
});

app.listen(PORT, (error) => {
  if (error) throw error;
  console.log(`Server running at http://localhost:${PORT}`);
});