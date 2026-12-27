"""The timer. It knows when it ends, and does not count: so it is exact however long it runs, and
nothing the window does can hold it up."""
import threading
import time


class Timer:
    def __init__(self, ring=lambda: None, now=time.monotonic, waits=True):
        self.ring, self.now, self.waits = ring, now, waits
        self.lock = threading.RLock()
        self.total = self.left = 300.0
        self.until = None      # when it ends, while it runs
        self.over = False
        self._round = 0

    def about(self):
        with self.lock:
            left = self.left if self.until is None else max(0.0, self.until - self.now())
            return {"total": self.total, "left": left, "running": self.until is not None, "over": self.over}

    def set(self, seconds):
        with self.lock:
            self._stop()
            self.total = self.left = float(max(0, min(359_999, seconds)))
            self.over = False
        return self.about()

    def start(self):
        with self.lock:
            if self.until is None and self.left > 0:
                self.over = False
                self.until = self.now() + self.left
                self._round += 1
                if self.waits:
                    threading.Thread(target=self._wait, args=(self._round,), daemon=True).start()
        return self.about()

    def pause(self):
        with self.lock:
            if self.until is not None:
                self.left = max(0.0, self.until - self.now())
                self._stop()
        return self.about()

    def reset(self):
        return self.set(self.total)

    def turn(self):
        """Another number after everything that is done with it."""
        return self._round

    def _stop(self):
        self.until = None
        self._round += 1

    def _wait(self, turn):
        # In short pieces, because a computer that slept meanwhile does not count the time it slept.
        while True:
            with self.lock:
                if turn != self._round or self.until is None:
                    return
                left = self.until - self.now()
                if left <= 0:
                    self.end()
                    break
            time.sleep(min(left, 0.25))
        self.ring()

    def end(self):
        with self.lock:
            self.left, self.over = 0.0, True
            self._stop()
