// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom';

// Nothing draws in here, and Jest does not know import.meta, which says where the worker is.
jest.mock("./dust/letters", () => ({ dustDraws: () => false, openAir: () => ({ fit() {}, end() {} }), Word: class {} }));
