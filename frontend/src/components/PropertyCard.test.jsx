import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import PropertyCard from "./PropertyCard";

const property = {
  id: 1,
  L_ListingID: "1118422731",
  L_Photos: JSON.stringify(["https://example.com/a.jpg", "https://example.com/b.jpg"]),
  L_Address: "1461 Laurel Way",
  L_City: "Beverly Hills",
  L_State: "CA",
  L_SystemPrice: 4500000,
  L_Keyword2: 4,
  LM_Dec_3: "3.0", // MySQL returns DECIMAL columns as strings
  LM_Int2_3: 3200,
};

// A tiny router lets the test see where a click navigates to
function renderCard(p = property) {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<PropertyCard property={p} />} />
        <Route path="/property/:id" element={<p>Detail page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => localStorage.clear());

test("shows the price, address, city/state and stats", () => {
  renderCard();
  expect(screen.getByText(`$${(4500000).toLocaleString()}`)).toBeInTheDocument();
  expect(screen.getByText("1461 Laurel Way")).toBeInTheDocument();
  expect(screen.getByText("Beverly Hills, CA")).toBeInTheDocument();
  expect(screen.getByText(`4 bd · 3.0 ba · ${(3200).toLocaleString()} sqft`)).toBeInTheDocument();
});

test("shows the first photo parsed from the L_Photos JSON", () => {
  renderCard();
  expect(screen.getByAltText("1461 Laurel Way")).toHaveAttribute("src", "https://example.com/a.jpg");
});

test("falls back gracefully when data is missing", () => {
  renderCard({
    ...property,
    L_Photos: null,
    L_Address: null,
    L_SystemPrice: null,
    L_Keyword2: null,
    LM_Dec_3: null,
    LM_Int2_3: null,
  });
  expect(screen.getByText("No photo available")).toBeInTheDocument();
  expect(screen.getByText("Price unavailable")).toBeInTheDocument();
  expect(screen.getByText("Address unavailable")).toBeInTheDocument();
  expect(screen.getByText("– bd · – ba · – sqft")).toBeInTheDocument();
});

test("clicking the card navigates to the detail page", () => {
  renderCard();
  fireEvent.click(screen.getByRole("link"));
  expect(screen.getByText("Detail page")).toBeInTheDocument();
});

test("pressing Enter on the card navigates to the detail page", () => {
  renderCard();
  fireEvent.keyDown(screen.getByRole("link"), { key: "Enter" });
  expect(screen.getByText("Detail page")).toBeInTheDocument();
});

test("the heart toggles the favorite without navigating", () => {
  renderCard();
  fireEvent.click(screen.getByRole("button", { name: "Add to favorites" }));
  expect(screen.getByRole("button", { name: "Remove from favorites" })).toBeInTheDocument();
  expect(screen.queryByText("Detail page")).not.toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem("idx-favorites"))).toEqual(["1118422731"]);
});

test("the photo arrows change the photo without navigating", () => {
  renderCard();
  fireEvent.click(screen.getByRole("button", { name: "Next photo" }));
  expect(screen.getByText("2 / 2")).toBeInTheDocument();
  expect(screen.queryByText("Detail page")).not.toBeInTheDocument();
});