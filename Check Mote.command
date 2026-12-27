#!/bin/bash
# Tries every Mac part of Mote and writes the result to the Desktop as "Mote check.txt".
exec bash "$(dirname "$0")/Open Mote.command" check
