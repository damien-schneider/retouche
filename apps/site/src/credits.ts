export const AUTHOR = {
  href: "https://x.com/damien_schneid",
  name: "Damien Schneider",
} as const;

export const PUBLISHER = {
  address: "200 rue de la Croix Nivert, 75015 Paris, France",
  name: AUTHOR.name,
  siret: "979 931 888 00023",
  status: "sole trader in France (entrepreneur individuel)",
} as const;

export const REPOSITORY = "damien-schneider/retouche";
