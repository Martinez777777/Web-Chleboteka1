<?php
declare(strict_types=1);

function defaultSiteContent(): array
{
    return [
        'siteName' => 'Chlebotéka',
        'tagline' => 'Chlieb, víno a dobré chvíle.',
        'logoUrl' => '',
        'heroImageUrl' => '/images/chleboteka-hero.jpg',
        'heroTitle' => 'Miesto, kde deň vonia čerstvým chlebom.',
        'heroDescription' => 'Remeselné pečivo, poctivý obed a pohár vína s ľuďmi, ktorých máte radi.',
        'aboutTitle' => 'Vitajte v Chlebotéke',
        'aboutText' => 'Sme miesto pre každodenné malé radosti. Ráno čerstvý chlieb a pečivo, na obed teplé domáce jedlo a večer dobré víno, syry a príjemné posedenie.',
        'enabledLanguages' => ['en', 'de', 'uk'],
        'translations' => [
            'en' => [
                'fields' => [
                    'siteName' => 'Chlebotéka',
                    'tagline' => 'Bread, wine and good moments.',
                    'heroTitle' => 'A place where every day smells of fresh bread.',
                    'heroDescription' => 'Artisan pastries, an honest lunch and a glass of wine with the people you love.',
                    'aboutTitle' => 'Welcome to Chlebotéka',
                    'aboutText' => 'We are a place for everyday little pleasures. Fresh bread and pastries in the morning, a warm homemade lunch, then good wine, cheese and an easy evening together.',
                    'seoTitle' => 'Chlebotéka — bread, wine and good moments',
                    'seoDescription' => 'Fresh pastries, warm lunches, wine and relaxed evenings at Chlebotéka.',
                ],
                'ui' => (object) [],
                'notices' => (object) [],
                'popups' => (object) [],
                'offerings' => [
                    'chlieb-pecivo' => ['title' => 'Bread and pastries', 'description' => 'Fragrant bread, fresh pastries and sweet treats from our bakery.'],
                    'obedove-menu' => ['title' => 'Hot lunch menu', 'description' => 'Something delicious from our kitchen every day.'],
                    'vinoteka' => ['title' => 'Wine and delicacies', 'description' => 'Selected wines, cheese and ham for a leisurely evening.'],
                ],
                'menuItems' => (object) [],
                'gallery' => (object) [],
            ],
            'de' => [
                'fields' => [
                    'siteName' => 'Chlebotéka',
                    'tagline' => 'Brot, Wein und schöne Momente.',
                    'heroTitle' => 'Ein Ort, an dem jeder Tag nach frischem Brot duftet.',
                    'heroDescription' => 'Handwerkliches Gebäck, ein ehrliches Mittagessen und ein Glas Wein mit lieben Menschen.',
                    'aboutTitle' => 'Willkommen in der Chlebotéka',
                    'aboutText' => 'Wir sind ein Ort für die kleinen Freuden des Alltags. Morgens frisches Brot und Gebäck, mittags ein warmes hausgemachtes Essen und abends guter Wein, Käse und ein gemütliches Beisammensein.',
                    'seoTitle' => 'Chlebotéka — Brot, Wein und schöne Momente',
                    'seoDescription' => 'Frisches Gebäck, warme Mittagessen, Wein und entspannte Abende in der Chlebotéka.',
                ],
                'ui' => (object) [],
                'notices' => (object) [],
                'popups' => (object) [],
                'offerings' => [
                    'chlieb-pecivo' => ['title' => 'Brot und Gebäck', 'description' => 'Duftendes Brot, frisches Gebäck und süße Köstlichkeiten aus unserer Bäckerei.'],
                    'obedove-menu' => ['title' => 'Warmes Mittagsmenü', 'description' => 'Jeden Tag etwas Gutes aus unserer Küche.'],
                    'vinoteka' => ['title' => 'Wein und Delikatessen', 'description' => 'Ausgewählte Weine, Käse und Schinken für einen langen Abend.'],
                ],
                'menuItems' => (object) [],
                'gallery' => (object) [],
            ],
            'uk' => [
                'fields' => [
                    'siteName' => 'Chlebotéka',
                    'tagline' => 'Хліб, вино та гарні миті.',
                    'heroTitle' => 'Місце, де щодня пахне свіжим хлібом.',
                    'heroDescription' => 'Реміснича випічка, ситний обід і келих вина поруч із близькими людьми.',
                    'aboutTitle' => 'Ласкаво просимо до Chlebotéka',
                    'aboutText' => 'Ми створили місце для маленьких щоденних радощів. Вранці — свіжий хліб і випічка, на обід — гаряча домашня страва, а ввечері — добре вино, сир і приємне товариство.',
                    'seoTitle' => 'Chlebotéka — хліб, вино та гарні миті',
                    'seoDescription' => 'Свіжа випічка, гарячі обіди, вино та затишні вечори у Chlebotéka.',
                ],
                'ui' => (object) [],
                'notices' => (object) [],
                'popups' => (object) [],
                'offerings' => [
                    'chlieb-pecivo' => ['title' => 'Хліб і випічка', 'description' => 'Ароматний хліб, свіжа випічка та солодощі з нашої пекарні.'],
                    'obedove-menu' => ['title' => 'Гаряче обіднє меню', 'description' => 'Щодня — щось смачне з нашої кухні.'],
                    'vinoteka' => ['title' => 'Вино та делікатеси', 'description' => 'Вишукані вина, сири та шинка для затишного вечора.'],
                ],
                'menuItems' => (object) [],
                'gallery' => (object) [],
            ],
        ],
        'sections' => [
            'hero' => true,
            'about' => true,
            'bakery' => true,
            'wine' => true,
            'lunch' => true,
            'evening' => true,
            'gallery' => true,
            'contact' => true,
        ],
        'notices' => [],
        'popups' => [],
        'offerings' => [
            [
                'id' => 'chlieb-pecivo',
                'title' => 'Chlieb a pečivo',
                'description' => 'Voňavý chlieb, čerstvé pečivo a sladké dobroty z pekárne.',
                'imageUrl' => '',
                'category' => 'bakery',
                'active' => true,
            ],
            [
                'id' => 'obedove-menu',
                'title' => 'Teplé obedové menu',
                'description' => 'Každý deň niečo dobré z našej kuchyne.',
                'imageUrl' => '',
                'category' => 'lunch',
                'active' => true,
            ],
            [
                'id' => 'vinoteka',
                'title' => 'Víno a delikatesy',
                'description' => 'Vyberané vína, syry a šunka na dlhšie večerné posedenie.',
                'imageUrl' => '',
                'category' => 'wine',
                'active' => true,
            ],
        ],
        'menuItems' => [],
        'gallery' => [],
        'contact' => [
            'address' => '',
            'phone' => '',
            'email' => '',
            'latitude' => null,
            'longitude' => null,
            'mapZoom' => 15,
        ],
        'openingHours' => [
            'Pondelok' => '',
            'Utorok' => '',
            'Streda' => '',
            'Štvrtok' => '',
            'Piatok' => '',
            'Sobota' => '',
            'Nedeľa' => '',
        ],
        'seoTitle' => 'Chlebotéka — chlieb, víno a dobré chvíle',
        'seoDescription' => 'Čerstvé pečivo, teplé obedy, víno a večerné posedenie v Chlebotéke.',
        'instagramUrl' => '',
        'facebookUrl' => '',
    ];
}

function publicSiteContent(array $content): array
{
    foreach (['notices', 'popups', 'offerings', 'menuItems', 'gallery'] as $list) {
        $content[$list] = array_values(array_filter(
            $content[$list] ?? [],
            static fn ($item): bool => is_array($item) && ($item['active'] ?? false) === true,
        ));
    }

    return $content;
}
