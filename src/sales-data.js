/* Major sales on PC stores — built in, and updated from sales.json in the book's GitHub repository
   (so new dates arrive without a new version). Times are UTC.
   sure: 'yes' = the store announced it · 'expected' = when it usually runs · 'maybe' = announced but in doubt */
window.TwbSalesData = {
  updated: '2026-12-13',
  sales: [
    { id: 'steam-winter-2026', store: 'Steam', name: 'Steam Winter Sale', start: '2026-12-17T18:00:00Z', end: '2027-01-04T18:00:00Z', sure: 'yes', note: 'Thousands of games discounted, plus voting in the Steam Awards.', url: 'https://store.steampowered.com/' },
    { id: 'epic-holiday-2026', store: 'Epic Games Store', name: 'Epic Holiday Sale', start: '2026-12-10T16:00:00Z', end: '2027-01-07T16:00:00Z', sure: 'expected', note: 'Usually comes with a free mystery game every day.', url: 'https://store.epicgames.com/' },
    { id: 'gog-winter-2026', store: 'GOG', name: 'GOG Winter Sale', start: '2026-12-14T14:00:00Z', end: '2027-01-02T23:00:00Z', sure: 'expected', note: 'DRM-free games; often a free game to keep at the start.', url: 'https://www.gog.com/' },
    { id: 'humble-winter-2026', store: 'Humble Store', name: 'Humble Winter Sale', start: '2026-12-11T18:00:00Z', end: '2027-01-08T18:00:00Z', sure: 'expected', note: 'Steam keys and more at a discount.', url: 'https://www.humblebundle.com/store' },
    { id: 'steam-lunar-2027', store: 'Steam', name: 'Steam Lunar New Year Sale', start: '2027-02-04T18:00:00Z', end: '2027-02-11T18:00:00Z', sure: 'expected', note: 'A smaller sale around Lunar New Year.', url: 'https://store.steampowered.com/' },
    { id: 'steam-nextfest-feb-2027', store: 'Steam', name: 'Steam Next Fest (demos)', start: '2027-02-22T18:00:00Z', end: '2027-03-01T18:00:00Z', sure: 'maybe', kind: 'event', note: 'Free demos of games coming out soon. Reported cancelled — Valve will say how it goes on early in 2027.', url: 'https://store.steampowered.com/sale/nextfest' },
    { id: 'steam-spring-2027', store: 'Steam', name: 'Steam Spring Sale', start: '2027-03-18T17:00:00Z', end: '2027-03-25T17:00:00Z', sure: 'yes', note: 'A week of big discounts.', url: 'https://store.steampowered.com/' },
    { id: 'gog-spring-2027', store: 'GOG', name: 'GOG Spring Sale', start: '2027-03-23T14:00:00Z', end: '2027-04-06T22:00:00Z', sure: 'expected', note: '', url: 'https://www.gog.com/' },
    { id: 'epic-mega-2027', store: 'Epic Games Store', name: 'Epic Mega Sale', start: '2027-05-13T15:00:00Z', end: '2027-06-10T15:00:00Z', sure: 'expected', note: 'Epic’s biggest sale of the year, usually with big free games.', url: 'https://store.epicgames.com/' },
    { id: 'steam-nextfest-jun-2027', store: 'Steam', name: 'Steam Next Fest (demos)', start: '2027-06-14T17:00:00Z', end: '2027-06-21T17:00:00Z', sure: 'yes', kind: 'event', note: 'Free demos of games coming out soon.', url: 'https://store.steampowered.com/sale/nextfest' },
    { id: 'ubisoft-summer-2027', store: 'Ubisoft Store', name: 'Ubisoft Summer Sale', start: '2027-06-17T09:00:00Z', end: '2027-07-08T09:00:00Z', sure: 'expected', note: '', url: 'https://store.ubisoft.com/' },
    { id: 'gog-summer-2027', store: 'GOG', name: 'GOG Summer Sale', start: '2027-06-21T14:00:00Z', end: '2027-07-05T22:00:00Z', sure: 'expected', note: '', url: 'https://www.gog.com/' },
    { id: 'steam-summer-2027', store: 'Steam', name: 'Steam Summer Sale', start: '2027-06-24T17:00:00Z', end: '2027-07-08T17:00:00Z', sure: 'yes', note: 'The biggest Steam sale of the year.', url: 'https://store.steampowered.com/' },
    { id: 'humble-summer-2027', store: 'Humble Store', name: 'Humble Summer Sale', start: '2027-06-24T17:00:00Z', end: '2027-07-08T17:00:00Z', sure: 'expected', note: '', url: 'https://www.humblebundle.com/store' },
    { id: 'ea-summer-2027', store: 'EA app', name: 'EA Summer Sale', start: '2027-06-24T17:00:00Z', end: '2027-07-08T17:00:00Z', sure: 'expected', note: '', url: 'https://www.ea.com/ea-app' },
    { id: 'steam-autumn-2027', store: 'Steam', name: 'Steam Autumn Sale', start: '2027-11-24T18:00:00Z', end: '2027-12-01T18:00:00Z', sure: 'expected', note: 'Runs over Black Friday.', url: 'https://store.steampowered.com/' },
    { id: 'epic-bf-2027', store: 'Epic Games Store', name: 'Epic Black Friday Sale', start: '2027-11-18T16:00:00Z', end: '2027-12-02T16:00:00Z', sure: 'expected', note: '', url: 'https://store.epicgames.com/' },
    { id: 'gog-bf-2027', store: 'GOG', name: 'GOG Black Friday Sale', start: '2027-11-22T14:00:00Z', end: '2027-12-02T22:00:00Z', sure: 'expected', note: '', url: 'https://www.gog.com/' },
    { id: 'steam-winter-2027', store: 'Steam', name: 'Steam Winter Sale', start: '2027-12-16T18:00:00Z', end: '2028-01-04T18:00:00Z', sure: 'expected', note: '', url: 'https://store.steampowered.com/' }
  ]
};
