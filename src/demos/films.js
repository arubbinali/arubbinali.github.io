// The films of the projects: how long they are, where their parts begin, the files to choose from, the sharpest one first, and a small one for slow lines.
// They are drawn by scripts/film.
const FILMS = {
  mysql: {
    long: 48.4667,
    parts: [[0, "Start"], [4.8, "Run a query"], [10.1, "Fix a typo"], [22.08, "Open a table"], [30.45, "Change data"], [37.67, "Table schema"]],
    poster: "/demos/mysql.jpg",
    files: [
      { src: "/demos/mysql-1440.mp4", type: 'video/mp4; codecs="av01.0.13M.10"', width: 2560, height: 1440, bitrate: 4.5e6 },
      { src: "/demos/mysql.mp4", type: 'video/mp4; codecs="avc1.64002a"', width: 1920, height: 1080, bitrate: 3.7e6 },
    ],
    small: { src: "/demos/mysql-720.mp4", type: 'video/mp4; codecs="avc1.640020"', width: 1280, height: 720, bitrate: 1e6 },
  },
};
export default FILMS;
