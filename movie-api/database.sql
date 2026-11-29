DROP TABLE IF EXISTS movies;

CREATE TABLE movies (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    genre VARCHAR(200) NOT NULL,
    release_year INTEGER NOT NULL
);

INSERT INTO movies (
    title,
    genre,
    release_year
)
VALUES
    ('Inception', 'Sci-Fi', 2010),
    ('The Matrix', 'Sci-Fi', 1999),
    ('Parasite', 'Thriller', 2019);

SELECT *
FROM movies
ORDER BY id;