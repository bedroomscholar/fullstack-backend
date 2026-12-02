// Takes a Joi schema and returns a middleware that checks req.body with it.
export default function validateMovie(schema) {
  return function (req, res, next) {
    // Express 5 leaves req.body undefined when the request has no body.
    const { error, value } = schema.validate(req.body ?? {}, {
      abortEarly: false, // collect every error, not only the first one
    });

    if (error) {
      return res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: "Movie data is invalid",
          details: error.details.map((detail) => detail.message),
        },
      });
    }

    // Replace the body with the validated and trimmed version.
    req.body = value;
    next();
  };
}