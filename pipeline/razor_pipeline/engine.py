"""Stockfish wrapper: full MultiPV sweeps and null-move threat search (HANDOFF 5.2, 5.9). Built in M1."""

from __future__ import annotations


def analyse_all_moves(*args, **kwargs):
    raise NotImplementedError("engine.analyse_all_moves is scheduled for a later milestone")


def best_line(*args, **kwargs):
    raise NotImplementedError("engine.best_line is scheduled for a later milestone")


def null_move_threat(*args, **kwargs):
    raise NotImplementedError("engine.null_move_threat is scheduled for a later milestone")
