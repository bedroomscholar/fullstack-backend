import Joi from "joi";

const maximumYear = new Date().getFullYear() + 5;

// One rule per field, shared by both schemas.
// 255 is the limit in the assignment. The table columns are VARCHAR(255) too.
const title = Joi.string().trim().min(1).max(255);
const genre = Joi.string().trim().min(1).max(255);

// strict() switches off type conversion for this field,
// so the string "2016" is rejected instead of being turned into 2016.
const year = Joi.number().strict().integer().min(1888).max(maximumYear);

// POST and PUT: every field is required.
export const movieCreateSchema = Joi.object({
  title: title.required(),
  genre: genre.required(),
  year: year.required(),
}).unknown(false);

// PATCH: every field is optional, but at least one must be present.
export const movieUpdateSchema = Joi.object({
  title,
  genre,
  year,
})
  .min(1)
  .unknown(false)
  .messages({
    "object.min": "body must contain at least one of: title, genre, year",
  });