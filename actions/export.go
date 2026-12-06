package actions

import "strings"

// CSVText keeps free text from running as a spreadsheet formula. Customer
// names come from the public booking form, so "=HYPERLINK(...)" must stay text.
func CSVText(cell string) string {
	if cell != "" && strings.ContainsRune("=+-@\t\r", rune(cell[0])) {
		return "'" + cell
	}

	return cell
}
