CREATE DATABASE space;
USE space;
CREATE TABLE planets (id INT PRIMARY KEY AUTO_INCREMENT, name VARCHAR(20) NOT NULL UNIQUE, radius_km INT NOT NULL, day_hours DECIMAL(6,1), moons INT DEFAULT 0);
INSERT INTO planets (name, radius_km, day_hours, moons) VALUES ('Mercury', 2440, 4222.6, 0), ('Venus', 6052, 2802.0, 0), ('Earth', 6371, 24.0, 1), ('Mars', 3390, 24.7, 2), ('Jupiter', 69911, 9.9, 97), ('Saturn', 58232, 10.7, 146), ('Uranus', 25362, 17.2, 28), ('Neptune', 24622, 16.1, 16);
CREATE TABLE missions (id INT PRIMARY KEY AUTO_INCREMENT, launched DATE NOT NULL, goal VARCHAR(12), name VARCHAR(30) NOT NULL);
INSERT INTO missions (launched, goal, name) VALUES ('1977-08-20', 'Neptune', 'Voyager 2'), ('1977-09-05', 'Saturn', 'Voyager 1'), ('1989-10-18', 'Jupiter', 'Galileo'), ('1997-10-15', 'Saturn', 'Cassini'), ('2004-08-03', 'Mercury', 'Messenger'), ('2011-08-05', 'Jupiter', 'Juno'), ('2020-07-30', 'Mars', 'Perseverance');
