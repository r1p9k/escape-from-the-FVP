Глибина лісу рахується у Blender (модуль `bpy` для Python, 5.3) і потрапляє в гру готовими смугами.

    python forest.py near|mid|far ШИРИНА ПРОМЕНІВ вихід.png forest|winter   # рендер однієї смуги
    python pack.py forest 4                                                # far4/mid4/near4.png → tex/forest-*.webp

Дерева, кора, папороть, трава, каміння: Poly Haven (CC0), шлях до них — змінна `P` у `forest.py`. Стовбури з корінням і гриби будує сам скрипт. У грі смуги показує `js/layers.js`.

Білка: `python squirrel.py ../tex/squirrel.bin` ліпить тіло (SDF), рахує затінення складок, колір, напрям і довжину шерсті та ваги кісток. Пасма вирощує вже гра (`js/squirrel.js`).
