import * as Movie from "../models/movieModel.js";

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

// GET /movies: return all, with optional filters and sorting
export async function getMovies(req, res) {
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

  if (
    sort !== undefined &&
    (typeof sort !== "string" || !Movie.SORT_FIELDS.includes(sort))
  ) {
    errors.push(`sort must be one of: ${Movie.SORT_FIELDS.join(", ")}`);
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

  const movies = await Movie.findAll({ genre, minYear: minYearNumber, sort });
  res.status(200).json(movies);
}

// GET /movies/:id: return one
export async function getMovieById(req, res) {
  const movie = await Movie.findById(res.locals.movieId);
  if (!movie) return sendMovieNotFound(res);
  res.status(200).json(movie);
}

// POST /movies: create
export async function addMovie(req, res) {
  const body = req.body ?? {};
  const errors = validateMovie(body, false);
  if (errors.length > 0) return sendValidationError(res, errors);

  const movie = await Movie.create(body);
  res.status(201).location(`${req.baseUrl}/${movie.id}`).json(movie);
}

// PUT /movies/:id: full replacement
export async function replaceMovie(req, res) {
  const body = req.body ?? {};
  const errors = validateMovie(body, false);
  if (errors.length > 0) return sendValidationError(res, errors);

  const movie = await Movie.replace(res.locals.movieId, body);
  if (!movie) return sendMovieNotFound(res);
  res.status(200).json(movie);
}

// PATCH /movies/:id: partial update
export async function updateMovie(req, res) {
  const body = req.body ?? {};
  const errors = validateMovie(body, true);
  if (errors.length > 0) return sendValidationError(res, errors);

  const hasKnownField = ["title", "genre", "year"].some(
    (field) => body[field] !== undefined
  );
  if (!hasKnownField) {
    return sendValidationError(res, [
      "body must contain at least one of: title, genre, year",
    ]);
  }

  const movie = await Movie.update(res.locals.movieId, body);
  if (!movie) return sendMovieNotFound(res);
  res.status(200).json(movie);
}

// DELETE /movies/:id
export async function deleteMovie(req, res) {
  const deleted = await Movie.remove(res.locals.movieId);
  if (!deleted) return sendMovieNotFound(res);
  res.status(204).send();
}