export interface PreferredMarketLocation {
  state: string;
  searchTerms: string[];
}

export const preferredMarketLocations: PreferredMarketLocation[] = [
  {
    state: "Andhra Pradesh",
    searchTerms: ["kurnool"],
  },
  {
    state: "Karnataka",
    searchTerms: ["kolar", "hubballi", "hubli", "bangarpet"],
  },
  {
    state: "Maharashtra",
    searchTerms: [
      "solapur",
      "sholapur",
      "nashik",
      "nasik",
      "lasalgaon",
      "satara",
    ],
  },
  {
    state: "Madhya Pradesh",
    searchTerms: [
      "sagar",
      "rehli",
      "indore",
      "bhopal",
      "harda",
      "harda apmc",
    ],
  },
];