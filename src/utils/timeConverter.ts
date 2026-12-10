export class TimeConverter {
	date: Date;
	constructor(timestamp: number) {
		this.date = new Date(timestamp);
	}

	public getDate() {
		let month = this.date.getMonth() + 1;
		let monthStr = month < 10 ? `0${month}` : `${month}`;
		let date = this.date.getDate();
		let dateStr = date < 10 ? `0${date}` : `${date}`;

		return `${this.date.getFullYear()}-${monthStr}-${dateStr}`;
	}
}
