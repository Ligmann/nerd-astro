"""
Emergency login, when the mail with the code does not come. Run on the server, in the container of the CMS:
  python awaria.py
Prints a code that works once, for 10 minutes, in place of the one from the mail. The password is still needed.
"""
from second_step import make_emergency

print(f'Kod awaryjny: {make_emergency()}')
print('Działa raz, przez 10 minut. Podaj hasło w CMS, a potem ten kod.')
