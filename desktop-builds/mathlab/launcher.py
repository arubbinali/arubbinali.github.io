"""Starts MathLab GUI, staying silent on computers without a sound device."""
import os

import pygame

try:
    pygame.mixer.init()
except pygame.error:
    os.environ["SDL_AUDIODRIVER"] = "dummy"

import mathlab_gui  # noqa: F401,E402  builds the window and runs it
