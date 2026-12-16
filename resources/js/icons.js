// Icons for the resources and ambitions (#132), shown with a small word under them. Our own
// drawings, after the tokens in the rulebook (not the game's artwork), in the text colour like the
// Bootstrap icons. The details (a barrel's bands, a crate's slats, a rocket's window) are cut out
// with masks, so they show on any background. The masks are defined once, in an SVG added to the page.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

const iconMasks = {
    fuel: "<ellipse cx=\"8\" cy=\"3.2\" rx=\"4.1\" ry=\"1.1\" fill=\"#777\"/><ellipse cx=\"10\" cy=\"3\" rx=\".9\" ry=\".4\" fill=\"#fff\"/>"
        + "<path d=\"M3 6.8c1.2.6 3 .9 5 .9s3.8-.3 5-.9M3 10.6c1.2.6 3 .9 5 .9s3.8-.3 5-.9\" stroke=\"#000\" stroke-width=\".9\" fill=\"none\"/>",
    materials: "<path d=\"M2 4.75L8 8l6-3.25M8 8v6.5\" stroke=\"#000\" stroke-width=\".7\" fill=\"none\"/>"
        + "<path d=\"M2 6.92l6 3.25M2 9.08l6 3.25M8 10.17l6-3.25M8 12.33l6-3.25\" stroke=\"#000\" stroke-width=\".6\" fill=\"none\"/>",
    weapons: "<circle cx=\"8\" cy=\"6\" r=\"1.2\" fill=\"#000\"/>",
    // A skyline cut out of the triangle (#264)
    cities: "<g transform=\"translate(3.7 5.2) scale(.54)\"><path d=\"M1 15V8.5h3V15zM5 15V4.5h3.2V15zM9.2 15V6.8h2.4V3.2l1.2-1.6 1.2 1.6v3.6H15V15z\" fill=\"#000\"/></g>"
};

// The pieces' triangle token (#264): a starport's and a city's
const pieceTriangle = "M8 .9c.5 0 .9.3 1.2.7l6.3 11.2c.5.9-.1 2-1.2 2H1.7c-1.1 0-1.7-1.1-1.2-2L6.8 1.6C7.1 1.2 7.5.9 8 .9z";

const iconShapes = {
    // An upright barrel with a filler cap
    fuel: "<path d=\"M3 3.2c0-1 2.2-1.8 5-1.8s5 .8 5 1.8v9.6c0 1-2.2 1.8-5 1.8s-5-.8-5-1.8z\"/>",
    // An isometric crate
    materials: "<path d=\"M8 1.5l6 3.25L8 8 2 4.75z\" opacity=\".55\"/><path d=\"M2 4.75L8 8v6.5l-6-3.25z\"/><path d=\"M8 8l6-3.25v6.5L8 14.5z\" opacity=\".8\"/>",
    // A rocket
    weapons: "<path d=\"M8 .8c2 1.7 2.6 4.2 2.6 6.7v4H5.4v-4c0-2.5.6-5 2.6-6.7z\"/><path d=\"M5.4 8.5L3 11v2.5L5.4 12zM10.6 8.5L13 11v2.5L10.6 12zM6.5 11.5h3L9 13H7z\"/>",
    // A four-pointed star
    relics: "<path d=\"M8 .8C8.6 5.4 10.6 7.4 15.2 8 10.6 8.6 8.6 10.6 8 15.2 7.4 10.6 5.4 8.6.8 8 5.4 7.4 7.4 5.4 8 .8z\"/>",
    // The pieces (#264), after the ship piece and the starport token, not the game's artwork. A ship
    // from the side, pointing left: its nose level with the deck, a notch under the hull, a stepped tower
    ships: "<path d=\"M.4 8.6L5.2 8.6h2.4l.8-.8h1.2V6.2h1.4V4.6h1.6V3.4h1v1.2h1.8v3.6l-1.3.8v2.6H9.8l-1-1.3-1 1.3H4.2z\"/>",
    // A starport: the triangle token with a dome and its mast cut out
    starports: "<path fill-rule=\"evenodd\" d=\"" + pieceTriangle + "M3.4 12.9h9.2v-.5a4.6 3.6 0 0 0-9.2 0zM9.2 8.2V5.6h.8v2.6z\"/>",
    // A city: the triangle with a skyline (its mask)
    cities: "<path d=\"" + pieceTriangle + "\"/>",
    // An Imperial ship (Blighted Reach): bulkier, with a raised pointed bow and a tall jagged tower
    imperial: "<path d=\"M.4 9.8L2.4 7.6 3.8 5.6l1.5 2.2h2.9l.8-1h1.2V5.2l.9-.9V3.1h.9v1l1.2-.7.4 1.2 1.2.6v2.3l.8 1.1v2l-1.3 1.4H9.6l-.9-1.1-.9 1.1H3.2z\"/>",
    // A Flagship (Blighted Reach), after the piece: a tower with two horns and notched sides
    flagship: "<path d=\"M2.7 15.3L3.8 12.3L4.9 12.1L4.9 10.7L6 10.7L6 9.2L4.9 9.2L4.9 5.6L7 3.3L6.5 5.2C7.3 6.1 9.1 6 9.5 4.9L9.5 3.1L11.5 0.7L11.5 7L10.4 7L10.4 8.3L11.5 8.3L11.5 10.7L12.1 10.9L13.6 15.3z\"/>"
};

function getIconShape(name) {
    // The shape, through its mask if it has one
    return iconMasks[name] != null ? "<g mask=\"url(#iconmask-" + name + ")\">" + iconShapes[name] + "</g>" : iconShapes[name];
}

function getIconSvg(inner) {
    return "<svg class=\"gameicon\" viewBox=\"0 0 16 16\" width=\"1em\" height=\"1em\" fill=\"currentColor\" aria-hidden=\"true\">" + inner + "</svg>";
}

function getBootstrapIcon(name) {
    return "<i class=\"bi " + name + "\" aria-hidden=\"true\"></i>";
}

const gameIcons = {
    fuel: getIconSvg(getIconShape("fuel")),
    materials: getIconSvg(getIconShape("materials")),
    weapons: getIconSvg(getIconShape("weapons")),
    relics: getIconSvg(getIconShape("relics")),
    psionics: getBootstrapIcon("bi-eye-fill"),
    captives: getBootstrapIcon("bi-person-lock"),
    trophies: getBootstrapIcon("bi-trophy-fill"),
    power: getBootstrapIcon("bi-lightning-charge-fill"),
    // The ambitions, as on their boxes: Tycoon is a barrel and a crate
    tycoon: getIconSvg("<g transform=\"translate(-1.4 2.2) scale(.72)\">" + getIconShape("fuel") + "</g><g transform=\"translate(5.6 2.2) scale(.72)\">" + getIconShape("materials") + "</g>"),
    tyrant: getBootstrapIcon("bi-person-lock"),
    warlord: getBootstrapIcon("bi-trophy-fill"),
    keeper: getIconSvg(getIconShape("relics")),
    empath: getBootstrapIcon("bi-eye-fill"),
    // The pieces on the board (#264)
    ships: getIconSvg(getIconShape("ships")),
    starports: getIconSvg(getIconShape("starports")),
    cities: getIconSvg(getIconShape("cities")),
    imperial: getIconSvg(getIconShape("imperial")),
    flagship: getIconSvg(getIconShape("flagship"))
};

function getGameIcon(name) {
    // e.g. "fuel", "citiesFuel", "cities" or "TYCOON". "" if it has none
    const key = String(name).replace(/^cities(?=.)/, "").toLowerCase();
    return gameIcons[key] || "";
}

document.addEventListener("DOMContentLoaded", () => {
    // The masks, once for the whole page. Not display: none, or the browser ignores them
    const defs = Object.keys(iconMasks).map(name => "<mask id=\"iconmask-" + name + "\" maskUnits=\"userSpaceOnUse\" x=\"0\" y=\"0\" width=\"16\" height=\"16\">"
        + "<rect width=\"16\" height=\"16\" fill=\"#fff\"/>" + iconMasks[name] + "</mask>").join("");
    document.body.insertAdjacentHTML("afterbegin", "<svg class=\"iconmasks\" width=\"0\" height=\"0\" aria-hidden=\"true\"><defs>" + defs + "</defs></svg>");

    // The tiles on the panel template, before it's copied for each player: the icon only (#152). The
    // word is kept for screen readers, hidden on screen, ready for translating the app later
    document.querySelectorAll(".resourcelabel[data-icon]").forEach(label => {
        const word = label.textContent.trim();
        label.title = word;
        label.classList.add("icononly");
        label.innerHTML = "<span class=\"tileicon\">" + getGameIcon(label.dataset.icon) + "</span><span class=\"visually-hidden\">" + word + "</span>";
    });
    // The pieces on the board (#264): the word and the icon both, the Display option choosing which
    // shows (sections.js). The icon carries the word for screen readers
    document.querySelectorAll("[data-piece]").forEach(label => {
        const name = label.dataset.pieceName;
        label.innerHTML = "<span class=\"pieceword\">" + label.innerHTML + "</span>";
        label.insertAdjacentHTML(label.dataset.pieceAt == "start" ? "afterbegin" : "beforeend", getPieceIconHtml(label.dataset.piece, name));
    });
});

function getPieceIconHtml(piece, name) {
    // An icon for ships, starports or cities, shown when the Display option is on (#264)
    return "<span class=\"pieceicon\" title=\"" + name + "\">" + getGameIcon(piece) + "<span class=\"visually-hidden\">" + name + "</span></span>";
}

function getFlagshipIconHtml() {
    // Before the word "Flagship", which always shows; hidden with the Display option's words (#264)
    return "<span class=\"pieceicon\" aria-hidden=\"true\">" + getGameIcon("flagship") + "</span>";
}

function getPieceLabelHtml(piece, word, name = word) {
    // The word or the icon, whichever the Display option shows (#264)
    return "<span class=\"pieceword\">" + word + "</span>" + getPieceIconHtml(piece, name);
}
