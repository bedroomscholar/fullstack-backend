// Largest value a PostgreSQL INTEGER column can hold.
const MAX_INT = 2147483647;

export default function validateMovieId(req, res, next) {
  const value = req.params.id;
  const id = Number(value);

  // Only digits, at least 1, and small enough for the id column.
  if (!/^\d+$/.test(value) || id < 1 || id > MAX_INT) {
    return res.status(400).json({
      error: {
        code: "INVALID_ID",
        message: "Movie id must be a positive integer",
      },
    });
  }

  res.locals.movieId = id;
  next();
}